/**
 * Shared CSV parsing, column auto-mapping, validation, and sample template helpers
 * for Skillyards CRM bulk imports.
 */

export function normalizeHeaderKey(header = "") {
  return String(header)
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function normalizePhoneKey(phone = "") {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Parses CSV text following RFC-4180 (handles UTF-8 BOM, quoted values with commas,
 * escaped double quotes "", and \r\n or \n newlines).
 */
export function parseCsvText(text = "") {
  const cleaned = String(text || "").replace(/^\uFEFF/, "");
  if (!cleaned.trim()) {
    return { headers: [], rows: [], rawRowCount: 0 };
  }

  const matrix = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const char = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) {
        matrix.push(row);
      }
      row = [];
      cell = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) {
        matrix.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v !== "")) {
    matrix.push(row);
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], rawRowCount: 0 };
  }

  const rawHeaders = matrix[0];
  const headers = rawHeaders.map((h, idx) => h || `Column_${idx + 1}`);
  const rows = [];

  for (let r = 1; r < matrix.length; r++) {
    const vals = matrix[r];
    if (!vals.some((v) => v !== "")) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] !== undefined ? vals[idx] : "";
    });
    rows.push(obj);
  }

  return { headers, rows, rawRowCount: rows.length };
}

/**
 * Automatically maps CSV columns to target CRM field definitions using normalized aliases.
 */
export function autoMapHeaders(csvHeaders = [], fieldsConfig = []) {
  const normalizedCsv = csvHeaders.map((h) => ({
    raw: h,
    norm: normalizeHeaderKey(h),
  }));

  const mapping = Object.fromEntries(fieldsConfig.map(field => [field.key, ""]));
  const used = new Set();
  // Reserve every exact match before attempting a partial match on any field.
  for (const exact of [true, false]) {
    for (const field of fieldsConfig) {
      if (mapping[field.key]) continue;
      const aliases = [field.key, field.label, ...(field.aliases || [])]
        .map(normalizeHeaderKey).filter(Boolean);
      const matches = normalizedCsv.filter(header => !used.has(header.raw) &&
        aliases.some(alias => exact ? header.norm === alias : header.norm.includes(alias)));
      if (matches.length === 1) {
        mapping[field.key] = matches[0].raw;
        used.add(matches[0].raw);
      }
    }
  }
  return mapping;
}

/**
 * Transforms parsed CSV rows into validated CRM payloads + per-row issues.
 */
export function buildMappedRows(
  parsedRows = [],
  mapping = {},
  fieldsConfig = [],
  existingPhones = []
) {
  const existingPhoneSet = new Set(
    existingPhones.map(normalizePhoneKey).filter(Boolean)
  );
  const seenInFile = new Set();

  return parsedRows.map((rawRow, index) => {
    const data = {};
    const errors = [];

    for (const field of fieldsConfig) {
      const csvCol = mapping[field.key];
      const val = csvCol ? String(rawRow[csvCol] ?? "").trim() : "";
      data[field.key] = val || field.defaultValue || "";

      if (field.required && !data[field.key]) {
        errors.push(`${field.label} missing`);
      }
    }

    const phoneVal = data.phone || data.studentPhone || "";
    const phoneKey = normalizePhoneKey(phoneVal);
    let isDuplicate = false;

    if (phoneKey && !errors.length) {
      if (existingPhoneSet.has(phoneKey) || seenInFile.has(phoneKey)) {
        isDuplicate = true;
      } else {
        seenInFile.add(phoneKey);
      }
    }

    return {
      rowIndex: index + 2, // 1-based Excel row (header = row 1)
      data,
      errors,
      isDuplicate,
      isValid: errors.length === 0,
    };
  });
}

/**
 * Generates and downloads a CSV template file in the browser.
 */
export function downloadCsvTemplate(filename, headers = [], sampleRows = []) {
  const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escapeCell).join(","),
    ...sampleRows.map((row) => row.map(escapeCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
