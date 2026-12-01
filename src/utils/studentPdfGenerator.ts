import jsPDF from "jspdf";
import { StudentPDFDiagram, StudentPDFDocument } from "../types";

/**
 * Converts LaTeX formulas to clean human-readable text for PDF rendering
 */
function cleanMathForPdf(text: string): string {
  if (!text) return "";
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1") // Strip markdown bold
    .replace(/\$\$/g, "")
    .replace(/\$/g, "")
    .replace(/\\implies\b/g, "⇒")
    .replace(/\\iff\b/g, "⇔")
    .replace(/\\to\b/g, "→")
    .replace(/\\longleftrightarrow\b/g, "⟷")
    .replace(/\\rightleftharpoons\b/g, "⇌")
    .replace(/\\left\(/g, "(")
    .replace(/\\right\)/g, ")")
    .replace(/\\left\[/g, "[")
    .replace(/\\right\]/g, "]")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\sqrt\[([^\]]+)\]\{([^}]+)\}/g, "($2)^(1/$1)")
    .replace(/\\pm\b/g, "±")
    .replace(/\\propto\b/g, "∝")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\times\b/g, "×")
    .replace(/\\div\b/g, "÷")
    .replace(/\\pi\b/g, "π")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\lambda\b/g, "λ")
    .replace(/\\Delta\b/g, "Δ")
    .replace(/\\nabla\b/g, "∇")
    .replace(/\\partial\b/g, "∂")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\neq\b|\\ne\b/g, "≠")
    .replace(/\\le\b|\\leq\b/g, "≤")
    .replace(/\\ge\b|\\geq\b/g, "≥")
    .replace(/\\in\b/g, "∈")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\rho\b/g, "ρ")
    .replace(/\\omega\b/g, "ω")
    .replace(/\\Phi\b/g, "Φ")
    .replace(/\\varepsilon_0\b/g, "ε₀")
    .replace(/\\varepsilon\b/g, "ε")
    .replace(/\\mu_0\b/g, "μ₀")
    .replace(/\\int\b/g, "∫")
    .replace(/\\sum\b/g, "Σ")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\circ\b/g, "°")
    .replace(/\\degree\b/g, "°")
    .replace(/\\mathbf\{([^}]+)\}/g, "$1")
    .replace(/\\mathrm\{([^}]+)\}/g, "$1")
    .replace(/\\vec\{([^}]+)\}/g, "$1")
    .replace(/\\bold\{([^}]+)\}/g, "$1")
    .replace(/\\text\{([^}]+)\}/g, "$1")
    .replace(/\\Big\||\\big\|/g, "|")
    .replace(/\\quad|\\qquad/g, "   ")
    .replace(/\\binom\{([^}]+)\}\{([^}]+)\}/g, "C($1,$2)")
    .replace(/\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}/g, "[$1]")
    .replace(/\\\\/g, ", ")
    .replace(/&/g, " ")
    .replace(/\^2\b/g, "²")
    .replace(/\^3\b/g, "³")
    .replace(/\^\{([^}]+)\}/g, "^($1)")
    .replace(/_\{([^}]+)\}/g, "_$1")
    .replace(/\\/g, "");
}

async function rasterizeSvgToPng(
  svgMarkup: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  try {
    const cleanSvg = svgMarkup
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");

    const viewBoxMatch = cleanSvg.match(/viewBox=["']\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*["']/i);
    const vbWidth = viewBoxMatch ? Math.max(100, Number(viewBoxMatch[3]) || 640) : 640;
    const vbHeight = viewBoxMatch ? Math.max(80, Number(viewBoxMatch[4]) || 360) : 360;

    const svgBlob = new Blob([cleanSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const dataUrl = await new Promise<string | null>((resolve) => {
      const img = new Image();
      const timeout = setTimeout(() => {
        URL.revokeObjectURL(url);
        resolve(null);
      }, 4000);
      img.onload = () => {
        clearTimeout(timeout);
        try {
          const scale = 2;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(vbWidth * scale);
          canvas.height = Math.round(vbHeight * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const pngUrl = canvas.toDataURL("image/png");
          URL.revokeObjectURL(url);
          resolve(pngUrl);
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });

    if (!dataUrl) return null;
    return { dataUrl, width: vbWidth, height: vbHeight };
  } catch {
    return null;
  }
}

/**
 * Generates a clean, professional, multi-page PDF document using jsPDF
 * formatted specifically for academic study and local student files.
 */
export function generateStudentPDF(
  docData: StudentPDFDocument,
  studentName?: string,
  rasterizedDiagrams?: Map<number, { dataUrl: string; width: number; height: number; diagram: StudentPDFDiagram }>
): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 16;
  const contentWidth = pageWidth - margin * 2; // 178mm
  let currentY = margin;

  const title = docData?.title || "Academic Study Notes";
  const subject = docData?.subject || "General";
  const grade = docData?.grade || "All Levels";
  const category = (docData?.category || "Complete Study Guide").toUpperCase();
  const description = docData?.description || "";
  const sections = Array.isArray(docData?.sections) ? docData.sections : [];

  // Helper for page numbers and header
  const totalPagesExp = "{total_pages_count_string}";

  const drawPageDecoration = (pageNum: number) => {
    // Top subtle rule & mini header on pages > 1
    if (pageNum > 1) {
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(title, margin, 10);
      doc.text(`${subject} • ${grade}`, pageWidth - margin, 10, { align: "right" });

      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.3);
      doc.line(margin, 12, pageWidth - margin, 12);
    }

    // Bottom footer on every page
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(148, 163, 184);
    doc.text("Pro Study Mind v2.0 • Student Academic Resource Library", margin, pageHeight - 7);
    
    // Page count
    const pageString = `Page ${pageNum}`;
    doc.text(pageString, pageWidth - margin, pageHeight - 7, { align: "right" });
  };

  const checkPageBreak = (neededHeight: number) => {
    if (currentY + neededHeight > pageHeight - 20) {
      doc.addPage();
      currentY = 18;
      const pageCount = (doc.internal as any).getNumberOfPages();
      drawPageDecoration(pageCount);
    }
  };

  // --- PAGE 1: HEADER & TITLE BLOCK ---
  drawPageDecoration(1);

  // Decorative Subject Header Ribbon
  const cleanTitleForHeader = cleanMathForPdf(title);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  const titleLines = doc.splitTextToSize(cleanTitleForHeader, contentWidth - 12);
  const ribbonHeight = Math.max(22, 12 + titleLines.length * 5.5);

  doc.setFillColor(30, 41, 59); // slate-800
  doc.roundedRect(margin, currentY, contentWidth, ribbonHeight, 3, 3, "F");

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(99, 102, 241); // indigo-500
  doc.text(category, margin + 6, currentY + 6.5);

  doc.setFontSize(titleLines.length > 2 ? 11 : 12.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.text(titleLines, margin + 6, currentY + 13.5);

  currentY += ribbonHeight + 4;

  // Metadata Card / Bar
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, currentY, contentWidth, 14, 2, 2, "FD");

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(71, 85, 105); // slate-600

  const metaText1 = `Subject: ${subject}`;
  const metaText2 = `Grade: ${grade}`;
  const metaText3 = `Date: ${new Date().toLocaleDateString()}`;
  const metaText4 = studentName ? `Student: ${studentName}` : `Verified Study Material`;

  doc.text(metaText1, margin + 4, currentY + 9);
  doc.text(metaText2, margin + 45, currentY + 9);
  doc.text(metaText3, margin + 95, currentY + 9);
  doc.text(metaText4, margin + 135, currentY + 9);

  currentY += 19;

  // Description / Objective Box
  if (description) {
    doc.setFontSize(9.5);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(71, 85, 105);
    const splitDesc = doc.splitTextToSize(`Overview: ${description}`, contentWidth);
    doc.text(splitDesc, margin, currentY);
    currentY += splitDesc.length * 4.5 + 4;
  }

  // Divider
  doc.setDrawColor(203, 213, 225); // slate-300
  doc.setLineWidth(0.5);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 7;

  // --- RENDER SECTIONS ---
  sections.forEach((sec, sIdx) => {
    checkPageBreak(25);

    // Section Number & Heading
    doc.setFillColor(241, 245, 249); // slate-100
    doc.roundedRect(margin, currentY - 2, contentWidth, 8, 1.5, 1.5, "F");

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(`${sIdx + 1}. ${sec.heading || "Section"}`, margin + 3, currentY + 3.5);
    currentY += 10;

    if (sec.subheading) {
      checkPageBreak(12);
      doc.setFontSize(9.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(79, 70, 229); // indigo-600
      doc.text(sec.subheading, margin + 2, currentY);
      currentY += 5;
    }

    // Paragraphs / Content lines
    const paragraphs = Array.isArray(sec.content) ? sec.content : [String(sec.content || "")];
    paragraphs.forEach((paragraph) => {
      checkPageBreak(15);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85); // slate-700

      const isBullet = paragraph.trim().startsWith("•") || paragraph.trim().startsWith("-");
      const cleanPara = cleanMathForPdf(isBullet ? paragraph.replace(/^[-•]\s*/, "") : paragraph);
      const textX = isBullet ? margin + 5 : margin + 1;
      const availableWidth = isBullet ? contentWidth - 6 : contentWidth - 2;

      if (isBullet) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(79, 70, 229);
        doc.text("•", margin + 1.5, currentY);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(51, 65, 85);
      }

      const wrapped = doc.splitTextToSize(cleanPara, availableWidth);
      doc.text(wrapped, textX, currentY);
      currentY += wrapped.length * 4.2 + 2;
    });

    // Callout boxes (Formulas, Key Definitions, Exam Tips, Practice Questions)
    if (sec.callouts && sec.callouts.length > 0) {
      sec.callouts.forEach((callout) => {
        const titleText = `${callout.type === "formula" ? "FORMULA" : callout.type === "exam_tip" ? "EXAM TIP" : callout.type === "key_definition" ? "KEY DEFINITION" : "PRACTICE QUESTION"}: ${callout.title}`;
        
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        const cleanCalloutText = cleanMathForPdf(callout.text);
        const bodyWrapped = doc.splitTextToSize(cleanCalloutText, contentWidth - 10);
        const boxHeight = 10 + bodyWrapped.length * 4 + 2;

        checkPageBreak(boxHeight + 5);

        // Styling based on callout type
        let bgColor = [248, 250, 252]; // slate-50
        let borderColor = [99, 102, 241]; // indigo-500
        let textColor = [79, 70, 229];

        if (callout.type === "formula") {
          bgColor = [240, 253, 250]; // teal-50
          borderColor = [20, 184, 166]; // teal-500
          textColor = [15, 118, 110];
        } else if (callout.type === "exam_tip") {
          bgColor = [255, 251, 235]; // amber-50
          borderColor = [245, 158, 11]; // amber-500
          textColor = [180, 83, 9];
        } else if (callout.type === "key_definition") {
          bgColor = [238, 242, 255]; // indigo-50
          borderColor = [99, 102, 241]; // indigo-500
          textColor = [67, 56, 202];
        } else if (callout.type === "practice_question") {
          bgColor = [254, 242, 242]; // rose-50
          borderColor = [244, 63, 94]; // rose-500
          textColor = [190, 18, 60];
        }

        // Callout card background
        doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
        doc.roundedRect(margin, currentY, contentWidth, boxHeight, 2, 2, "F");

        // Accent left bar
        doc.setFillColor(borderColor[0], borderColor[1], borderColor[2]);
        doc.rect(margin, currentY, 2.5, boxHeight, "F");

        // Callout Title
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        doc.text(titleText, margin + 5, currentY + 5.5);

        // Callout Body
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(30, 41, 59); // slate-800
        doc.text(bodyWrapped, margin + 5, currentY + 10);

        currentY += boxHeight + 4;
      });
    }

    // Render any diagram mapped to this section
    if (rasterizedDiagrams) {
      const secDiagrams = Array.from(rasterizedDiagrams.values()).filter(
        (item) => (item.diagram.sectionIndex ?? 1) === sIdx
      );
      secDiagrams.forEach((item, dIdx) => {
        const aspect = item.height / Math.max(1, item.width);
        const targetW = Math.min(contentWidth - 8, 162);
        const targetH = Math.min(100, targetW * aspect);
        const boxTotalH = targetH + 18;
        checkPageBreak(boxTotalH + 4);

        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.4);
        doc.roundedRect(margin, currentY, contentWidth, boxTotalH, 2.5, 2.5, "FD");

        doc.setFontSize(8.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(79, 70, 229);
        doc.text(
          cleanMathForPdf(`Diagram ${sIdx + 1}.${dIdx + 1}: ${item.diagram.title}`),
          margin + 4,
          currentY + 5.5
        );

        const imgX = margin + (contentWidth - targetW) / 2;
        doc.addImage(item.dataUrl, "PNG", imgX, currentY + 8, targetW, targetH);

        doc.setFontSize(7.5);
        doc.setFont("helvetica", "italic");
        doc.setTextColor(71, 85, 105);
        const capLines = doc.splitTextToSize(cleanMathForPdf(item.diagram.caption), contentWidth - 8);
        doc.text(capLines.slice(0, 2), margin + 4, currentY + targetH + 12.5);

        currentY += boxTotalH + 5;
      });
    }

    currentY += 4;
  });

  // Render any leftover diagrams whose sectionIndex exceeded sections.length
  if (rasterizedDiagrams) {
    const leftovers = Array.from(rasterizedDiagrams.values()).filter((item) => {
      const idx = item.diagram.sectionIndex ?? 1;
      return idx < 0 || idx >= sections.length;
    });
    leftovers.forEach((item, dIdx) => {
      const aspect = item.height / Math.max(1, item.width);
      const targetW = Math.min(contentWidth - 8, 162);
      const targetH = Math.min(100, targetW * aspect);
      const boxTotalH = targetH + 18;
      checkPageBreak(boxTotalH + 4);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, currentY, contentWidth, boxTotalH, 2.5, 2.5, "FD");
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(79, 70, 229);
      doc.text(cleanMathForPdf(`Figure ${dIdx + 1}: ${item.diagram.title}`), margin + 4, currentY + 5.5);
      const imgX = margin + (contentWidth - targetW) / 2;
      doc.addImage(item.dataUrl, "PNG", imgX, currentY + 8, targetW, targetH);
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(71, 85, 105);
      doc.text(cleanMathForPdf(item.diagram.caption), margin + 4, currentY + targetH + 12.5);
      currentY += boxTotalH + 5;
    });
  }

  return doc;
}

export async function generateStudentPDFAsync(
  docData: StudentPDFDocument,
  studentName?: string
): Promise<jsPDF> {
  const diagramMap = new Map<
    number,
    { dataUrl: string; width: number; height: number; diagram: StudentPDFDiagram }
  >();
  if (Array.isArray(docData?.diagrams) && docData.diagrams.length > 0) {
    await Promise.all(
      docData.diagrams.map(async (diagram, idx) => {
        if (!diagram?.svg) return;
        const raster = await rasterizeSvgToPng(diagram.svg);
        if (raster) {
          diagramMap.set(idx, { ...raster, diagram });
        }
      })
    );
  }
  return generateStudentPDF(docData, studentName, diagramMap);
}

/**
 * Triggers a direct download to the user's local disk/downloads folder.
 */
export function downloadStudentPDFFile(docData: StudentPDFDocument, studentName?: string): string {
  const doc = generateStudentPDF(docData, studentName);
  const rawTitle = docData?.title || "Student_Study_Notes";
  const cleanTitle = rawTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${cleanTitle}.pdf`;
  doc.save(fileName);
  return fileName;
}

export async function downloadStudentPDFFileAsync(
  docData: StudentPDFDocument,
  studentName?: string
): Promise<string> {
  const doc = await generateStudentPDFAsync(docData, studentName);
  const rawTitle = docData?.title || "Student_Study_Notes";
  const cleanTitle = rawTitle.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${cleanTitle}.pdf`;
  doc.save(fileName);
  return fileName;
}

/**
 * Generates an in-memory Data URL or Blob URL for instant live preview inside an iframe/viewer.
 */
export function getStudentPDFDataUrl(docData: StudentPDFDocument, studentName?: string): string {
  const doc = generateStudentPDF(docData, studentName);
  return doc.output("datauristring");
}
