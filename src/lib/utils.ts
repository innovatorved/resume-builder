import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ResumeData } from "@/types/resume";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DOWNLOAD_BUTTON_BASE_CLASSES = "h-auto px-8 py-5 text-lg font-semibold gap-3";

/**
 * Extracts a JSON object string from raw LLM output (stripping markdown fences or surrounding prose).
 */
export function cleanJsonText(raw: string): string {
  const text = raw.trim();
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1).trim();
  }
  return text;
}

const EMPTY_RESUME_DATA: ResumeData = {
  personalInfo: {
    name: "",
    title: "",
    phone: "",
    email: "",
    linkedin: "",
    location: "",
  },
  summary: "",
  experience: [],
  education: [],
  skills: [],
  certifications: [],
  projects: [],
  languages: [],
};

/**
 * Safely parses stored resume JSON data whether returned as a string or pre-parsed object.
 */
export function parseResumeData(data: unknown): ResumeData {
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === "object") {
        return parsed as ResumeData;
      }
    } catch {
      return { ...EMPTY_RESUME_DATA, personalInfo: { ...EMPTY_RESUME_DATA.personalInfo } };
    }
  }
  if (data && typeof data === "object") {
    return data as ResumeData;
  }
  return { ...EMPTY_RESUME_DATA, personalInfo: { ...EMPTY_RESUME_DATA.personalInfo } };
}
