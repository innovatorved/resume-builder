import type { APIRoute } from "astro";
import { and, desc, eq, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare-env";
import { db } from "@/lib/db";
import { resume, resumeVersion } from "@/lib/db/schema";
import { sha256Hex } from "@/lib/latex/hash";
import { deleteR2Object } from "@/lib/r2/presigned";
import type { ResumeData } from "@/types/resume";

const MAX_VERSIONS_PER_RESUME = 5;

export const GET: APIRoute = async ({ request }) => {
  try {
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session?.user) {
      return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const url = new URL(request.url);
    const resumeId = url.searchParams.get("resumeId");

    if (!resumeId) {
      return new Response(JSON.stringify({ success: false, error: "resumeId is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Verify user owns the resume
    const [owned] = await db
      .select({ id: resume.id })
      .from(resume)
      .where(and(eq(resume.id, resumeId), eq(resume.userId, session.user.id)))
      .limit(1);

    if (!owned) {
      return new Response(JSON.stringify({ success: false, error: "Resume not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const versions = await db
      .select()
      .from(resumeVersion)
      .where(eq(resumeVersion.resumeId, resumeId))
      .orderBy(desc(resumeVersion.versionNumber));

    return new Response(
      JSON.stringify({
        success: true,
        data: versions,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch versions",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session?.user) {
      return new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const body = (await request.json()) as {
      resumeId?: string;
      sourceKey?: string;
      pdfKey?: string;
      structuredData?: ResumeData;
      rawLatex?: string;
      isLatexCustom?: boolean;
      changeSummary?: string;
    };
    const { resumeId, sourceKey, pdfKey, structuredData, rawLatex, isLatexCustom, changeSummary } =
      body;

    if (!resumeId || !sourceKey || !structuredData) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "resumeId, sourceKey, and structuredData are required",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const expectedSourcePrefix = `resumes/${session.user.id}/${resumeId}/source/`;
    if (typeof sourceKey !== "string" || !sourceKey.startsWith(expectedSourcePrefix)) {
      return new Response(JSON.stringify({ success: false, error: "Invalid sourceKey prefix" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (pdfKey !== undefined && pdfKey !== null) {
      const expectedPdfPrefix = `resumes/${session.user.id}/${resumeId}/pdf/`;
      if (typeof pdfKey !== "string" || !pdfKey.startsWith(expectedPdfPrefix)) {
        return new Response(JSON.stringify({ success: false, error: "Invalid pdfKey prefix" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    if (typeof rawLatex === "string" && rawLatex.length > 500_000) {
      return new Response(
        JSON.stringify({ success: false, error: "LaTeX source exceeds 500 KB limit" }),
        { status: 413, headers: { "Content-Type": "application/json" } }
      );
    }

    // Verify ownership
    const [ownedResume] = await db
      .select()
      .from(resume)
      .where(and(eq(resume.id, resumeId), eq(resume.userId, session.user.id)))
      .limit(1);

    if (!ownedResume) {
      return new Response(JSON.stringify({ success: false, error: "Resume not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const versionId = crypto.randomUUID();
    const now = new Date();
    const sourceHash =
      pdfKey && typeof rawLatex === "string" && rawLatex.length > 0
        ? await sha256Hex(rawLatex)
        : null;

    const nextVersionNumber = await db.transaction(async (tx) => {
      const [latestVersion] = await tx
        .select({ versionNumber: resumeVersion.versionNumber })
        .from(resumeVersion)
        .where(eq(resumeVersion.resumeId, resumeId))
        .orderBy(desc(resumeVersion.versionNumber))
        .limit(1);

      const versionNumber = (latestVersion?.versionNumber || 0) + 1;

      await tx.insert(resumeVersion).values({
        id: versionId,
        resumeId,
        versionNumber,
        sourceKey,
        pdfKey: pdfKey || null,
        sourceHash,
        structuredData: structuredData as ResumeData,
        rawLatex: rawLatex || null,
        isLatexCustom: Boolean(isLatexCustom),
        changeSummary: changeSummary || `Version ${versionNumber}`,
        createdAt: now,
      });

      await tx
        .update(resume)
        .set({
          currentVersionId: versionId,
          updatedAt: now,
          data: structuredData as ResumeData,
        })
        .where(eq(resume.id, resumeId));

      return versionNumber;
    });

    const env = await getCloudflareEnv(locals);

    // Prune older versions beyond MAX_VERSIONS_PER_RESUME and clean up their R2 objects
    const allVersions = await db
      .select({
        id: resumeVersion.id,
        sourceKey: resumeVersion.sourceKey,
        pdfKey: resumeVersion.pdfKey,
      })
      .from(resumeVersion)
      .where(eq(resumeVersion.resumeId, resumeId))
      .orderBy(desc(resumeVersion.versionNumber));

    const excessVersions = allVersions.slice(MAX_VERSIONS_PER_RESUME);
    if (excessVersions.length > 0) {
      const excessIds = excessVersions.map((v) => v.id);
      await db.delete(resumeVersion).where(inArray(resumeVersion.id, excessIds));
      await Promise.allSettled(
        excessVersions
          .filter((v) => Boolean(v.pdfKey))
          .flatMap((v) => [
            deleteR2Object(v.sourceKey, env),
            deleteR2Object(v.pdfKey, env),
          ])
      );
    }

    const knowledgeService = env.KNOWLEDGE_AGENT;
    if (knowledgeService) {
      const target = new URL(
        `/users/${encodeURIComponent(session.user.id)}/resumes/sync`,
        "https://knowledge-agent.internal"
      );
      const internalSecret = env.INTERNAL_SERVICE_KEY || process.env.INTERNAL_SERVICE_KEY || "";
      const syncHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (internalSecret) syncHeaders["x-internal-secret"] = internalSecret;
      try {
        const syncResponse = await knowledgeService.fetch(
          new Request(target, {
            method: "POST",
            headers: syncHeaders,
            body: JSON.stringify({
              resumeId,
              versionId,
              name: ownedResume.name,
              data: structuredData,
              rawLatex: rawLatex || "",
            }),
          })
        );
        if (!syncResponse.ok) {
          console.warn("[create-version] Knowledge sync warning:", syncResponse.status);
        }
      } catch (error) {
        console.warn(
          "[create-version] Knowledge sync unavailable:",
          error instanceof Error ? error.message : "unknown error"
        );
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: versionId,
          versionNumber: nextVersionNumber,
          changeSummary: changeSummary || `Version ${nextVersionNumber}`,
          createdAt: now,
        },
      }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[create-version] Error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Failed to create version",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
