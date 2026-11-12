import { NextResponse } from "next/server";
import { parseResume } from "@/lib/groq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const form = await request.formData(), file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Resume file is required." }, { status: 400 });
    if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Resume must be 5 MB or smaller." }, { status: 413 });
    const name = file.name.toLowerCase(), type = file.type.toLowerCase(), buffer = Buffer.from(await file.arrayBuffer()); let text = "";
    if (name.endsWith(".txt") || type === "text/plain") text = buffer.toString("utf8");
    else if (name.endsWith(".pdf") || type === "application/pdf") { const pdfParse = (await import("pdf-parse")).default; text = (await pdfParse(buffer)).text; }
    else if (name.endsWith(".docx") || type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") text = (await (await import("mammoth")).extractRawText({ buffer })).value;
    else return NextResponse.json({ error: "Upload PDF, DOCX, or TXT files only." }, { status: 415 });
    if (text.trim().length < 40) return NextResponse.json({ error: "This file appears scanned or unreadable. Paste the resume text instead." }, { status: 422 });
    return NextResponse.json({ resume: await parseResume(text) });
  } catch (error) { const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 422; return NextResponse.json({ error: error instanceof Error ? error.message : "Resume parsing failed." }, { status }); }
}
