import { NextResponse } from "next/server";
import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import { ResumeSchema } from "@/lib/schemas";

const RequestSchema = z.object({ format: z.enum(["pdf", "docx"]), resume: z.unknown() });
function normalizeResume(value: unknown) {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const contact = source.contact && typeof source.contact === "object" ? source.contact as Record<string, unknown> : {};
  const arrayOfText = (input: unknown) => Array.isArray(input) ? input.map(item => String(item ?? "")).filter(Boolean) : [];
  const experience = Array.isArray(source.experience) ? source.experience.map(item => {
    const entry = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { title: String(entry.title ?? ""), employer: String(entry.employer ?? ""), dates: String(entry.dates ?? ""), bullets: arrayOfText(entry.bullets) };
  }) : [];
  const education = Array.isArray(source.education) ? source.education.map(item => {
    const entry = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { school: String(entry.school ?? ""), degree: String(entry.degree ?? ""), dates: String(entry.dates ?? "") };
  }) : [];
  const projects = Array.isArray(source.projects) ? source.projects.map(item => {
    const entry = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { name: String(entry.name ?? ""), description: String(entry.description ?? "") };
  }) : [];
  return ResumeSchema.parse({
    contact: { name: String(contact.name ?? ""), email: String(contact.email ?? ""), phone: String(contact.phone ?? ""), links: arrayOfText(contact.links) },
    summary: String(source.summary ?? ""), experience, education, skills: arrayOfText(source.skills),
    projects, certifications: arrayOfText(source.certifications),
  });
}
const sectionTitles = new Set(["SUMMARY", "EXPERIENCE", "SKILLS", "EDUCATION", "PROJECTS", "CERTIFICATIONS"]);
function lines(resume: z.infer<typeof ResumeSchema>) {
  return [
    resume.contact.name, [resume.contact.email, resume.contact.phone, ...resume.contact.links].filter(Boolean).join(" | "), "",
    "SUMMARY", resume.summary, "",
    ...(resume.experience.length ? ["EXPERIENCE", ...resume.experience.flatMap(item => [`${item.title} | ${item.employer} | ${item.dates}`, ...item.bullets.map(b => `• ${b}`)]), ""] : []),
    ...(resume.skills.length ? ["SKILLS", resume.skills.join(", "), ""] : []),
    ...(resume.education.length ? ["EDUCATION", ...resume.education.map(item => `${item.degree} | ${item.school} | ${item.dates}`), ""] : []),
    ...(resume.projects.length ? ["PROJECTS", ...resume.projects.flatMap(item => [`${item.name}:`, item.description]), ""] : []),
    ...(resume.certifications.length ? ["CERTIFICATIONS", ...resume.certifications, ""] : []),
  ];
}

function wrapText(text: string, font: Awaited<ReturnType<PDFDocument["embedFont"]>>, size: number, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const result: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) current = candidate;
    else { result.push(current); current = word; }
  }
  if (current) result.push(current);
  return result.length ? result : [""];
}

async function createPdf(resume: z.infer<typeof ResumeSchema>) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margin = 54;
  const contentWidth = 612 - margin * 2;
  const color = rgb(0.10, 0.12, 0.18);
  const muted = rgb(0.30, 0.34, 0.42);
  let page = pdf.addPage([612, 792]);
  let y = page.getHeight() - 52;
  const ensureSpace = (height: number) => {
    if (y - height < 48) { page = pdf.addPage([612, 792]); y = page.getHeight() - 52; }
  };
  const drawWrapped = (value: string, size: number, font = regular, lineGap = 3, textColor = color, indent = 0) => {
    const available = contentWidth - indent;
    for (const line of wrapText(value, font, size, available)) {
      ensureSpace(size + lineGap);
      page.drawText(line, { x: margin + indent, y, size, font, color: textColor });
      y -= size + lineGap;
    }
  };
  const drawHeading = (value: string) => {
    ensureSpace(28);
    y -= 8;
    page.drawText(value, { x: margin, y, size: 11, font: bold, color });
    y -= 7;
    page.drawLine({ start: { x: margin, y }, end: { x: margin + contentWidth, y }, thickness: 0.7, color: muted });
    y -= 12;
  };
  const data = lines(resume);
  drawWrapped(data[0] || "Resume", 22, bold, 4);
  if (data[1]) drawWrapped(data[1], 9, regular, 3, muted);
  y -= 8;
  for (const value of data.slice(2)) {
    if (!value) { y -= 7; continue; }
    if (sectionTitles.has(value)) { drawHeading(value); continue; }
    if (value.startsWith("•")) drawWrapped(value, 10, regular, 3, color, 14);
    else drawWrapped(value, 10, value.includes(" | ") ? bold : regular, 4);
  }
  return pdf.save();
}

export async function POST(request: Request) {
  try {
    const requestBody = RequestSchema.parse(await request.json());
    const resume = normalizeResume(requestBody.resume);
    const text = lines(resume);
    if (requestBody.format === "docx") {
      const document = new Document({ sections: [{ children: text.map((line, index) => new Paragraph({ text: line, heading: index === 0 ? HeadingLevel.TITLE : ["SUMMARY", "EXPERIENCE", "SKILLS", "EDUCATION", "PROJECTS", "CERTIFICATIONS"].includes(line) ? HeadingLevel.HEADING_1 : undefined })) }] });
      const buffer = await Packer.toBuffer(document);
      return new Response(new Blob([new Uint8Array(buffer)]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": 'attachment; filename="resumelift-resume.docx"' } });
    }
    return new Response(new Blob([new Uint8Array(await createPdf(resume))]), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="resumelift-tailored-resume.pdf"' } });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] EXPORT_ERROR`, error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Export failed." }, { status: 400 });
  }
}
