import { NextResponse } from "next/server";
import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { OnePageResumeSchema, ResumeSchema } from "@/lib/schemas";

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
    resume.contact.name || "Resume", [resume.contact.email, resume.contact.phone, ...resume.contact.links].filter(Boolean).join(" | "), "",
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

async function createPdf(resume: z.infer<typeof OnePageResumeSchema>) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margin = 38;
  const contentWidth = 612 - margin * 2;
  const top = 754;
  const bottom = 36;
  const color = rgb(0.10, 0.12, 0.18);
  const muted = rgb(0.30, 0.34, 0.42);
  type Font = typeof regular;
  type Block = { text: string; wrapped: string[]; size: number; font: Font; before: number; after: number; indent: number; heading: boolean; textColor: ReturnType<typeof rgb> };

  const createLayout = (bodySize: number) => {
    const data = lines(resume);
    const blocks: Block[] = [];
    for (let index = 0; index < data.length; index++) {
      const value = data[index];
      if (!value) continue;
      const isHeading = sectionTitles.has(value);
      const isName = index === 0;
      const isContact = index === 1;
      const isBullet = value.startsWith("•");
      const size = isName ? Math.min(20, bodySize * 2) : isContact ? 8 : isHeading ? bodySize + 1 : bodySize;
      const font = isName || isHeading || (index > 1 && value.includes(" | ")) ? bold : regular;
      const indent = isBullet ? 12 : 0;
      const text = isName && !value ? "Resume" : value;
      blocks.push({
        text,
        wrapped: wrapText(text, font, size, contentWidth - indent),
        size,
        font,
        before: isHeading ? 5 : 0,
        after: isHeading ? 3 : isName ? 3 : isContact ? 5 : 1,
        indent,
        heading: isHeading,
        textColor: isContact ? muted : color,
      });
    }
    const height = blocks.reduce((total, block) => total + block.before + block.wrapped.length * (block.size + 1.5) + block.after + (block.heading ? 3 : 0), 0);
    return { blocks, height };
  };

  let layout = createLayout(10);
  for (const size of [10, 9.5, 9, 8.5, 8]) {
    const candidate = createLayout(size);
    if (candidate.height <= top - bottom) {
      layout = candidate;
      break;
    }
    layout = candidate;
  }
  if (layout.height > top - bottom) throw new Error("The optimized resume cannot fit legibly on one page. Shorten the resume and try again.");

  const page = pdf.addPage([612, 792]);
  let y = top;
  for (const block of layout.blocks) {
    y -= block.before;
    for (const text of block.wrapped) {
      page.drawText(text, { x: margin + block.indent, y, size: block.size, font: block.font, color: block.textColor });
      y -= block.size + 1.5;
    }
    if (block.heading) {
      page.drawLine({ start: { x: margin, y: y + 1 }, end: { x: margin + contentWidth, y: y + 1 }, thickness: 0.6, color: muted });
      y -= 3;
    }
    y -= block.after;
  }
  if (y < bottom) throw new Error("The optimized resume exceeded the one-page layout.");
  return pdf.save();
}

function createDocx(resume: z.infer<typeof OnePageResumeSchema>) {
  const data = lines(resume);
  const firstLine = data[0] || "Resume";
  const children = data.map((line, index) => {
    if (!line) return null;
    const isHeading = sectionTitles.has(line);
    const isTitle = index === 0;
    const isContact = index === 1;
    const isRole = index > 1 && line.includes(" | ");
    const size = isTitle ? 34 : isHeading ? 20 : isContact ? 16 : 18;
    return new Paragraph({
      children: [new TextRun({ text: isTitle ? firstLine : line, font: "Arial", size, bold: isTitle || isHeading || isRole })],
      spacing: { before: isHeading ? 90 : 0, after: isHeading ? 30 : isTitle ? 35 : 15, line: 220 },
      keepNext: isHeading,
    });
  }).filter((paragraph): paragraph is Paragraph => paragraph !== null);
  return new Document({
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 540, bottom: 540, left: 680, right: 680 } } },
      children,
    }],
  });
}

export async function POST(request: Request) {
  try {
    const requestBody = RequestSchema.parse(await request.json());
    const resume = OnePageResumeSchema.parse(normalizeResume(requestBody.resume));
    if (requestBody.format === "docx") {
      const document = createDocx(resume);
      const buffer = await Packer.toBuffer(document);
      return new Response(new Blob([new Uint8Array(buffer)]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": 'attachment; filename="resumelift-resume.docx"' } });
    }
    return new Response(new Blob([new Uint8Array(await createPdf(resume))]), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="resumelift-tailored-resume.pdf"' } });
  } catch (error) {
    console.error(`[${new Date().toISOString()}] EXPORT_ERROR`, error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Export failed." }, { status: 400 });
  }
}
