const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  WidthType,
  ShadingType
} = require("docx");
const fs = require("fs");
const path = require("path");

function createHeaderSection(collegeName, subjectName, practical) {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: collegeName || "DEPARTMENT OF COMPUTER ENGINEERING",
          bold: true,
          size: 28,
          color: "1E3A8A"
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `LABORATORY JOURNAL — ${subjectName.toUpperCase()}`,
          bold: true,
          size: 22,
          color: "475569"
        })
      ]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Practical #${practical.number}: ${practical.title}`,
          bold: true,
          size: 26,
          color: "0F172A"
        })
      ]
    })
  ];
}

function createMetadataTable(practical, studentInfo) {
  const statusStr = [
    practical.performed ? "Performed ✓" : "Performed ✗",
    practical.checked ? "Checked ✓" : "Checked ✗",
    practical.signed ? "Signed ✓" : "Signed ✗",
    practical.submitted ? "Submitted ✓" : "Submitted ✗"
  ].join("  |  ");

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: "Practical No:", bold: true })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: String(practical.number) })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: "Date Performed:", bold: true })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: practical.updatedAt ? new Date(practical.updatedAt).toLocaleDateString() : new Date().toLocaleDateString() })] })]
          })
        ]
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: "Student Name:", bold: true })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: studentInfo?.name || "Student" })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: "Roll No / Batch:", bold: true })] })]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: `${studentInfo?.rollNumber || "21CE045"} (${studentInfo?.batch || "B1"})` })] })]
          })
        ]
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            shading: { fill: "F1F5F9", type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: "Status Flags:", bold: true })] })]
          }),
          new TableCell({
            columnSpan: 3,
            width: { size: 75, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: statusStr, bold: true, color: "2563EB" })] })]
          })
        ]
      })
    ]
  });
}

function createSectionHeading(title) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    children: [
      new TextRun({
        text: title,
        bold: true,
        size: 24,
        color: "1E3A8A"
      })
    ]
  });
}

function createTextBody(text) {
  if (!text || !text.trim()) {
    return [new Paragraph({ children: [new TextRun({ text: "N/A", italic: true, color: "64748B" })] })];
  }
  const lines = text.split("\n");
  return lines.map(line => new Paragraph({
    spacing: { after: 80 },
    children: [new TextRun({ text: line, size: 22 })]
  }));
}

function createCodeBlock(code, language) {
  if (!code || !code.trim()) {
    return [new Paragraph({ children: [new TextRun({ text: "// No code provided", italic: true, color: "64748B" })] })];
  }
  const lines = code.split("\n");
  const paragraphs = lines.map(line => new Paragraph({
    spacing: { after: 20 },
    children: [
      new TextRun({
        text: line,
        font: "Consolas",
        size: 19,
        color: "0F172A"
      })
    ]
  }));

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { fill: "F8FAFC", type: ShadingType.CLEAR },
              margins: { top: 120, bottom: 120, left: 120, right: 120 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
                bottom: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
                left: { style: BorderStyle.SINGLE, size: 6, color: "2563EB" },
                right: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" }
              },
              children: [
                new Paragraph({
                  spacing: { after: 80 },
                  children: [new TextRun({ text: `[${(language || "code").toUpperCase()}]`, bold: true, size: 18, color: "2563EB" })]
                }),
                ...paragraphs
              ]
            })
          ]
        })
      ]
    })
  ];
}

function createVivaTable(vivaNotes) {
  if (!vivaNotes || vivaNotes.length === 0) {
    return [new Paragraph({ children: [new TextRun({ text: "No viva Q&A recorded.", italic: true, color: "64748B" })] })];
  }

  const rows = [
    new TableRow({
      children: [
        new TableCell({
          width: { size: 40, type: WidthType.PERCENTAGE },
          shading: { fill: "1E3A8A", type: ShadingType.CLEAR },
          children: [new Paragraph({ children: [new TextRun({ text: "Question", bold: true, color: "FFFFFF" })] })]
        }),
        new TableCell({
          width: { size: 60, type: WidthType.PERCENTAGE },
          shading: { fill: "1E3A8A", type: ShadingType.CLEAR },
          children: [new Paragraph({ children: [new TextRun({ text: "Answer & Notes", bold: true, color: "FFFFFF" })] })]
        })
      ]
    })
  ];

  vivaNotes.forEach(v => {
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            shading: v.important ? { fill: "FEF3C7", type: ShadingType.CLEAR } : undefined,
            children: [new Paragraph({ children: [new TextRun({ text: `${v.important ? "★ " : ""}${v.question}`, bold: v.important })] })]
          }),
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: v.answer || "N/A" })] })]
          })
        ]
      })
    );
  });

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows
    })
  ];
}

function createSignatureBlock() {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "94A3B8" } },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Lab Faculty Signature", bold: true })] })]
          }),
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "94A3B8" } },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Grade / Marks", bold: true })] })]
          }),
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "94A3B8" } },
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "HOD Signature & Stamp", bold: true })] })]
          })
        ]
      })
    ]
  });
}

async function generatePracticalDocx(practical, subjectName, collegeName, studentInfo) {
  const children = [
    ...createHeaderSection(collegeName, subjectName, practical),
    createMetadataTable(practical, studentInfo),

    createSectionHeading("1. AIM"),
    ...createTextBody(practical.aim),

    createSectionHeading("2. THEORY & PRINCIPLES"),
    ...createTextBody(practical.theory),

    createSectionHeading("3. ALGORITHM / PROCEDURE"),
    ...createTextBody(practical.algorithm),

    createSectionHeading("4. SOURCE CODE"),
    ...createCodeBlock(practical.code, practical.codeLanguage),

    createSectionHeading("5. OUTPUT & RESULTS"),
    ...createTextBody(practical.outputImages?.length ? `Attached ${practical.outputImages.length} output screenshots/results in journal annexure.` : "Output verified successfully."),

    createSectionHeading("6. CONCLUSION"),
    ...createTextBody(practical.conclusion),

    createSectionHeading("7. VIVA VOCE PREPARATION NOTES"),
    ...createVivaTable(practical.vivaNotes),

    new Paragraph({ spacing: { before: 400, after: 100 }, children: [] }),
    createSignatureBlock()
  ];

  const doc = new Document({
    sections: [{ children }]
  });

  return await Packer.toBuffer(doc);
}

module.exports = {
  generatePracticalDocx
};
