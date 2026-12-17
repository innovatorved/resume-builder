import { escapeLatex, formatLatexText } from "@/lib/latex/escape";
import type { ResumeData } from "@/types/resume";

export interface ResumeTemplate {
  id: string;
  name: string;
  description: string;
  engine: "pdftex" | "xelatex";
  generate: (data: ResumeData) => string;
}

export function generateCleanModern(data: ResumeData): string {
  const {
    personalInfo,
    summary,
    experience = [],
    education = [],
    skills = [],
    certifications = [],
    projects = [],
    languages = [],
  } = data || {};

  let tex = `\\documentclass[10pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[margin=0.5in]{geometry}
\\usepackage{titlesec}
\\usepackage{enumitem}
\\usepackage{hyperref}
\\usepackage{xcolor}
\\setlength{\\parindent}{0pt}

\\usepackage[default]{lato}
\\usepackage[T1]{fontenc}

% Color Definitions
\\definecolor{primary}{HTML}{2b2b2b}
\\definecolor{accent}{HTML}{003366}

% Style Settings
\\urlstyle{same}
\\pagestyle{empty}

\\titleformat{\\section}{\\large\\bfseries\\scshape\\raggedright}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{7pt}{5pt}

\\begin{document}

% --- HEADER ---
\\begin{center}
    {\\Huge \\textbf{${escapeLatex(personalInfo?.name?.toUpperCase() || "CANDIDATE NAME")}}} \\\\
    ${personalInfo?.title?.trim() ? `\\vspace{2pt}\n    {\\color{accent} \\large ${escapeLatex(personalInfo.title)}} \\\\` : ""}
    \\vspace{4pt}
    \\small 
    ${(() => {
      const parts: string[] = [];
      const sanitizeHrefUrl = (url: string) =>
        url.replace(/\\/g, "%5C").replace(/%/g, "\\%").replace(/#/g, "\\#").replace(/[{}]/g, "");
      if (personalInfo?.phone?.trim()) parts.push(escapeLatex(personalInfo.phone.trim()));
      if (personalInfo?.email?.trim()) {
        const cleanEmail = personalInfo.email.trim();
        parts.push(`\\href{mailto:${sanitizeHrefUrl(cleanEmail)}}{${escapeLatex(cleanEmail)}}`);
      }
      if (personalInfo?.linkedin?.trim()) {
        let cleanLi = personalInfo.linkedin.trim().replace(/^https?:\/\//, "");
        if (!cleanLi.startsWith("linkedin.com") && !cleanLi.startsWith("www.linkedin.com")) {
          cleanLi = `linkedin.com/in/${cleanLi}`;
        }
        parts.push(`\\href{https://${sanitizeHrefUrl(cleanLi)}}{Linkedin}`);
      }
      if (personalInfo?.github?.trim()) {
        let cleanGh = personalInfo.github.trim().replace(/^https?:\/\//, "");
        if (!cleanGh.startsWith("github.com") && !cleanGh.startsWith("www.github.com")) {
          cleanGh = `github.com/${cleanGh}`;
        }
        parts.push(`\\href{https://${sanitizeHrefUrl(cleanGh)}}{Github}`);
      }
      if (personalInfo?.website?.trim()) {
        const cleanWeb = personalInfo.website.trim().replace(/^https?:\/\//, "");
        parts.push(`\\href{https://${sanitizeHrefUrl(cleanWeb)}}{Portfolio}`);
      }
      if (personalInfo?.location?.trim()) parts.push(escapeLatex(personalInfo.location.trim()));
      return parts.join(" \\ $|$ \\ ");
    })()}
\\end{center}
`;

  if (summary?.trim()) {
    tex += `\n% --- SUMMARY ---\n\\section{Summary}\n${escapeLatex(summary.trim())}\n`;
  }

  const filteredSkills = (skills || [])
    .map((s) => {
      if (typeof s === "string") return s.trim();
      if (s && typeof s === "object") {
        const obj = s as { category?: unknown; items?: unknown; name?: unknown };
        if (typeof obj.category === "string" && typeof obj.items === "string") {
          return `${obj.category}: ${obj.items}`.trim();
        }
        if (typeof obj.name === "string") return obj.name.trim();
      }
      return "";
    })
    .filter(Boolean);
  if (filteredSkills.length > 0) {
    tex += `\n% --- SKILLS ---\n\\section{Technical Skills}\n`;
    tex += `\\begin{itemize}[leftmargin=0.15in, labelsep=0.5em, itemsep=-2pt]\n`;
    filteredSkills.forEach((skill) => {
      const colonIndex = skill.indexOf(":");
      if (colonIndex !== -1) {
        const cat = skill
          .slice(0, colonIndex)
          .trim()
          .replace(/^[-*•]\s*/, "");
        const items = skill.slice(colonIndex + 1).trim();
        tex += `    \\item \\textbf{${escapeLatex(cat)}:} ${escapeLatex(items)}\n`;
      } else {
        tex += `    \\item ${escapeLatex(skill.trim().replace(/^[-*•]\s*/, ""))}\n`;
      }
    });
    tex += `\\end{itemize}\n`;
  }

  if (experience && experience.length > 0) {
    tex += `\n% --- EXPERIENCE ---\n\\section{Professional Experience}\n`;
    experience.forEach((exp) => {
      const dateRange = [exp.startDate, exp.endDate].filter(Boolean).map(escapeLatex).join(" -- ");
      const locStr = exp.location ? ` \\hfill ${escapeLatex(exp.location)}` : "";
      const dateStr = dateRange ? ` \\hfill ${dateRange}` : "";
      tex += `\\textbf{${escapeLatex(exp.company)}}${locStr} \\\\\n`;
      tex += `\\textit{${escapeLatex(exp.title)}}${dateStr}\n`;
      if (exp.description?.trim()) {
        tex += `\\\\ ${escapeLatex(exp.description.trim())}\n`;
      }
      const filteredResps = (exp.responsibilities || [])
        .map((r) => r?.trim().replace(/^[-*•]\s*/, ""))
        .filter(Boolean);
      if (filteredResps.length > 0) {
        tex += `\\begin{itemize}[noitemsep, topsep=2pt]\n`;
        filteredResps.forEach((resp) => {
          tex += `    \\item ${formatLatexText(resp)}\n`;
        });
        tex += `\\end{itemize}\n`;
      }
      tex += `\n`;
    });
  }

  if (certifications && certifications.length > 0) {
    tex += `% --- CERTIFICATIONS ---\n\\section{Certifications}\n`;
    tex += `\\begin{itemize}[leftmargin=0.15in, labelsep=0.5em, itemsep=-2pt]\n`;
    certifications.forEach((cert) => {
      let certLine = `    \\item \\textbf{${escapeLatex(cert.title)}}`;
      if (cert.issuer) certLine += ` | \\textit{${escapeLatex(cert.issuer)}}`;
      if (cert.date) certLine += ` \\hfill ${escapeLatex(cert.date)}`;
      tex += `${certLine}\n`;
    });
    tex += `\\end{itemize}\n\n`;
  }

  if (projects && projects.length > 0) {
    tex += `% --- PROJECTS ---\n\\section{Key Projects}\n`;
    projects.forEach((proj) => {
      let projHeader = `\\textbf{${escapeLatex(proj.title)}}`;
      if (proj.technologies) {
        projHeader += ` $|$ \\textit{${escapeLatex(proj.technologies)}}`;
      }
      if (proj.date) {
        projHeader += ` \\hfill ${escapeLatex(proj.date)}`;
      }
      tex += `${projHeader}\n`;
      if (proj.description) {
        tex += `\\begin{itemize}[noitemsep, topsep=0pt]\n`;
        const descLines = proj.description
          .split("\n")
          .map((l) => l.trim().replace(/^[-*•]\s*/, ""))
          .filter(Boolean);
        descLines.forEach((line) => {
          tex += `    \\item ${formatLatexText(line)}\n`;
        });
        tex += `\\end{itemize}\n`;
      }
      tex += `\n`;
    });
  }

  if (education && education.length > 0) {
    tex += `% --- EDUCATION ---\n\\section{Education}\n`;
    education.forEach((edu) => {
      const dateRange = [edu.startDate, edu.endDate].filter(Boolean).map(escapeLatex).join(" -- ");
      const dateStr = dateRange ? ` \\hfill ${dateRange}` : "";
      const locStr = edu.location ? ` \\hfill ${escapeLatex(edu.location)}` : "";
      tex += `\\textbf{${escapeLatex(edu.institution)}}${dateStr} \\\\\n`;
      tex += `${escapeLatex(edu.degree)}${locStr} \\\\\n\n`;
    });
  }

  if (languages && languages.length > 0) {
    tex += `% --- LANGUAGES ---\n\\section{Languages}\n`;
    const langStrings = languages
      .map((lang) => {
        if (typeof lang === "string") return escapeLatex(lang);
        if (lang && typeof lang === "object") {
          return lang.level
            ? `\\textbf{${escapeLatex(lang.name)}} (${escapeLatex(lang.level)})`
            : `\\textbf{${escapeLatex(lang.name)}}`;
        }
        return "";
      })
      .filter(Boolean);
    tex += `${langStrings.join(", ")}\n`;
  }

  tex += `\n\\end{document}\n`;
  return tex;
}

export function generateClassicAcademic(data: ResumeData): string {
  const {
    personalInfo,
    summary,
    experience = [],
    education = [],
    skills = [],
    projects = [],
  } = data || {};

  let tex = `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[margin=0.75in]{geometry}
\\usepackage{hyperref}
\\usepackage{parskip}
\\pagestyle{empty}

\\begin{document}

\\begin{center}
    {\\Large \\textbf{${escapeLatex(personalInfo?.name || "YOUR NAME")}}} \\\\[4pt]
    ${personalInfo?.location ? `${escapeLatex(personalInfo.location)} $\\cdot$ ` : ""}
    ${personalInfo?.phone ? `${escapeLatex(personalInfo.phone)} $\\cdot$ ` : ""}
    ${personalInfo?.email ? `\\href{mailto:${escapeLatex(personalInfo.email)}}{${escapeLatex(personalInfo.email)}}` : ""}
\\end{center}

\\vspace{4pt}
\\hrule
\\vspace{8pt}
`;

  if (summary) {
    tex += `\\subsection*{Professional Summary}\n${escapeLatex(summary)}\n\n`;
  }

  if (education && education.length > 0) {
    tex += `\\subsection*{Education}\n`;
    education.forEach((edu) => {
      tex += `\\textbf{${escapeLatex(edu.institution)}} \\hfill ${escapeLatex(edu.startDate || "")} -- ${escapeLatex(edu.endDate)}\\\\\n`;
      tex += `\\textit{${escapeLatex(edu.degree)}} \\hfill ${escapeLatex(edu.location)}\\\\[6pt]\n`;
    });
  }

  if (experience && experience.length > 0) {
    tex += `\\subsection*{Experience}\n`;
    experience.forEach((exp) => {
      tex += `\\textbf{${escapeLatex(exp.company)}} \\hfill ${escapeLatex(exp.location)}\\\\\n`;
      tex += `\\textit{${escapeLatex(exp.title)}} \\hfill ${escapeLatex(exp.startDate || "")} -- ${escapeLatex(exp.endDate)}\n`;
      const resps = (exp.responsibilities || []).filter((r) => r.trim());
      if (resps.length > 0) {
        tex += `\\begin{itemize}\\setlength\\itemsep{0em}\n`;
        resps.forEach((r) => {
          tex += `    \\item ${escapeLatex(r)}\n`;
        });
        tex += `\\end{itemize}\n`;
      }
      tex += `\\vspace{4pt}\n`;
    });
  }

  if (skills && skills.length > 0) {
    tex += `\\subsection*{Skills}\n`;
    tex += `${escapeLatex(skills.filter((s) => s.trim()).join(", "))}\n\n`;
  }

  if (projects && projects.length > 0) {
    tex += `\\subsection*{Projects}\n`;
    projects.forEach((proj) => {
      tex += `\\textbf{${escapeLatex(proj.title)}}`;
      if (proj.technologies) tex += ` --- \\textit{${escapeLatex(proj.technologies)}}`;
      tex += `\\\\\n${escapeLatex(proj.description)}\\\\[4pt]\n`;
    });
  }

  tex += `\\end{document}\n`;
  return tex;
}

export const TEMPLATES: Record<string, ResumeTemplate> = {
  "clean-modern": {
    id: "clean-modern",
    name: "Clean Modern",
    description: "Sleek single-column tech resume with clean dividers and section highlights.",
    engine: "pdftex",
    generate: generateCleanModern,
  },
  "classic-academic": {
    id: "classic-academic",
    name: "Classic Academic",
    description:
      "Traditional serif format with generous margins, perfect for research and academic roles.",
    engine: "pdftex",
    generate: generateClassicAcademic,
  },
};

export function getTemplate(id?: string): ResumeTemplate {
  if (id && TEMPLATES[id]) {
    return TEMPLATES[id];
  }
  return TEMPLATES["clean-modern"];
}
