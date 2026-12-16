import { describe, expect, test } from "bun:test";
import { sha256Hex } from "../latex/hash";
import {
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  isValidStorageExtension,
  isValidStorageId,
} from "./presigned";

describe("R2 presigned storage validation", () => {
  test("accepts valid storage IDs and rejects path traversal", () => {
    expect(isValidStorageId("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
    expect(isValidStorageId("user_abc-123")).toBe(true);
    expect(isValidStorageId("../../other-user/resume-1")).toBe(false);
    expect(isValidStorageId("a/b")).toBe(false);
    expect(isValidStorageId("")).toBe(false);
    expect(isValidStorageId("x".repeat(201))).toBe(false);
  });

  test("allowlists only expected file extensions", () => {
    expect(isValidStorageExtension("tex")).toBe(true);
    expect(isValidStorageExtension("pdf")).toBe(true);
    expect(isValidStorageExtension("bin")).toBe(true);
    expect(isValidStorageExtension("html")).toBe(false);
    expect(isValidStorageExtension("pdf/../../evil")).toBe(false);
  });

  test("createPresignedUploadUrl rejects traversal IDs and disallowed extensions", async () => {
    await expect(
      createPresignedUploadUrl({
        userId: "user-1",
        resumeId: "../../other/resume",
        versionId: "v-1",
        type: "pdf",
        contentType: "application/pdf",
      })
    ).rejects.toThrow("Invalid storage identifier");

    await expect(
      createPresignedUploadUrl({
        userId: "user-1",
        resumeId: "resume-1",
        versionId: "v-1",
        type: "pdf",
        contentType: "application/pdf",
        extension: "exe",
      })
    ).rejects.toThrow("Invalid file extension");
  });

  test("createPresignedUploadUrl generates a SigV4 presigned R2 URL", async () => {
    const { uploadUrl, key } = await createPresignedUploadUrl({
      userId: "user-1",
      resumeId: "resume-1",
      versionId: "v-1",
      type: "source",
      contentType: "application/x-latex",
      extension: "tex",
      env: {
        R2_ACCOUNT_ID: "testaccount",
        R2_ACCESS_KEY_ID: "testkey",
        R2_SECRET_ACCESS_KEY: "testsecret",
        R2_BUCKET: "test-bucket",
      },
    });
    expect(key).toBe("resumes/user-1/resume-1/source/v-1.tex");
    expect(uploadUrl).toContain(
      "https://testaccount.r2.cloudflarestorage.com/test-bucket/resumes/user-1/resume-1/source/v-1.tex"
    );
    expect(uploadUrl).toContain("X-Amz-Signature=");
    expect(uploadUrl).toContain("X-Amz-Expires=180");
  });

  test("createPresignedDownloadUrl supports inline disposition and clamped expiry", async () => {
    const url = await createPresignedDownloadUrl({
      key: "resumes/user-1/resume-1/pdf/v-1.pdf",
      filename: "resume.pdf",
      disposition: "inline",
      contentType: "application/pdf",
      expiresInSeconds: 900,
      env: {
        R2_ACCOUNT_ID: "testaccount",
        R2_ACCESS_KEY_ID: "testkey",
        R2_SECRET_ACCESS_KEY: "testsecret",
        R2_BUCKET: "test-bucket",
      },
    });
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("X-Amz-Expires=900");
    expect(url).toContain("response-content-disposition=inline");
    expect(url).toContain("response-content-type=application%2Fpdf");
  });

  test("sha256Hex produces deterministic 64-char hex hashes", async () => {
    const a = await sha256Hex("\\documentclass{article}");
    const b = await sha256Hex("\\documentclass{article}");
    const c = await sha256Hex("\\documentclass{report}");
    expect(a).toHaveLength(64);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
