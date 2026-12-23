const form = document.getElementById("import-form");
const fileInput = document.getElementById("document-file");
const result = document.getElementById("import-result");
const message = document.getElementById("import-message");
const titleInput = document.getElementById("import-title-value");
const bodyInput = document.getElementById("import-body");
const sizeLabel = document.getElementById("import-size");
const convertButton = document.getElementById("convert");
const continueButton = document.getElementById("use-draft");
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_BYTES = 24 * 1024;
const MAX_PDF_PAGES = 100;

async function checkAccess() {
  const response = await fetch("/api/admin/import-access", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("Your administrator session has expired. Sign in again to import a document.");
}

function updateSize() {
  const count = new TextEncoder().encode(bodyInput.value).byteLength;
  sizeLabel.textContent = `${count.toLocaleString()} of ${MAX_TEXT_BYTES.toLocaleString()} bytes. Review text and reading order before saving.`;
  continueButton.disabled = count > MAX_TEXT_BYTES || !bodyInput.value.trim();
  return count;
}

function loadMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/assets/vendor/mammoth.browser.min.js";
    script.onload = () => window.mammoth ? resolve(window.mammoth) : reject(new Error("The Word importer could not be loaded."));
    script.onerror = () => reject(new Error("The Word importer could not be loaded."));
    document.head.append(script);
  });
}

async function extractPdf(file) {
  const pdfjs = await import("/assets/vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/assets/vendor/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error(`PDFs must have ${MAX_PDF_PAGES} pages or fewer.`);
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      message.textContent = `Reading page ${pageNumber} of ${pdf.numPages}…`;
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (typeof item.str !== "string") continue;
        text += item.str;
        text += item.hasEOL ? "\n" : " ";
      }
      pages.push(text.trim());
      page.cleanup();
    }
    return pages.filter(Boolean).join("\n\n");
  } finally {
    await task.destroy();
  }
}

async function extractDocx(file) {
  const mammoth = await loadMammoth();
  const extracted = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return extracted.value.trim();
}

form.addEventListener("change", (event) => {
  if (event.target.name !== "format") return;
  fileInput.value = "";
  fileInput.accept = event.target.value === "pdf" ? ".pdf,application/pdf" : ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  result.hidden = true;
  message.textContent = "";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = fileInput.files[0];
  const format = new FormData(form).get("format");
  if (!file) return;
  result.hidden = true;
  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    message.textContent = "Choose a nonempty file no larger than 10 MB.";
    return;
  }
  if (!file.name.toLowerCase().endsWith(`.${format}`)) {
    message.textContent = `Choose a .${format} file for the selected document type.`;
    return;
  }
  convertButton.disabled = true;
  message.textContent = "Extracting text…";
  try {
    await checkAccess();
    const extracted = format === "pdf" ? await extractPdf(file) : await extractDocx(file);
    if (!extracted.trim()) throw new Error("No text was found. Scanned PDFs need OCR before import.");
    titleInput.value = file.name.replace(/\.(pdf|docx)$/iu, "").slice(0, 160);
    bodyInput.value = extracted.replace(/\r\n?/gu, "\n");
    result.hidden = false;
    updateSize();
    message.textContent = "Text extracted. Check the result below.";
  } catch (error) {
    message.textContent = error.message || "The file could not be read. Check that it is a valid, unencrypted document.";
  } finally {
    convertButton.disabled = false;
  }
});

bodyInput.addEventListener("input", updateSize);
continueButton.addEventListener("click", async () => {
  if (!titleInput.value.trim()) {
    titleInput.focus();
    message.textContent = "Enter a title before continuing.";
    return;
  }
  if (updateSize() > MAX_TEXT_BYTES || !bodyInput.value.trim()) return;
  continueButton.disabled = true;
  try {
    await checkAccess();
    sessionStorage.setItem("portfolio-import-draft", JSON.stringify({ title: titleInput.value.trim(), body: bodyInput.value }));
    location.assign("/admin/");
  } catch (error) {
    message.textContent = error.message || "The draft could not be transferred to the editor.";
    continueButton.disabled = false;
  }
});
