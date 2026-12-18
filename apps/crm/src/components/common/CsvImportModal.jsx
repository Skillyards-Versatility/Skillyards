"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  Upload,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  ArrowRight,
  RotateCcw,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  parseCsvText,
  autoMapHeaders,
  buildMappedRows,
  downloadCsvTemplate,
} from "@/lib/csvImport";

export default function CsvImportModal({
  isOpen,
  onClose,
  title = "Import Records via CSV",
  subtitle = "Upload a .csv file or paste spreadsheet rows to bulk import records",
  fields = [],
  sampleFilename = "import_template.csv",
  sampleRows = [],
  existingPhones = [],
  onImport,
}) {
  const fileInputRef = useRef(null);

  const [step, setStep] = useState("upload"); // upload | map | done
  const [fileName, setFileName] = useState("");
  const [rawText, setRawText] = useState("");
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [parsedRows, setParsedRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parseError, setParseError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const mappedPreview = useMemo(
    () => buildMappedRows(parsedRows, mapping, fields, existingPhones),
    [parsedRows, mapping, fields, existingPhones]
  );

  const stats = useMemo(() => {
    let valid = 0;
    let duplicates = 0;
    let invalid = 0;
    for (const row of mappedPreview) {
      if (!row.isValid) {
        invalid++;
      } else if (row.isDuplicate) {
        duplicates++;
      } else {
        valid++;
      }
    }
    const readyCount = skipDuplicates ? valid : valid + duplicates;
    return {
      total: mappedPreview.length,
      valid,
      duplicates,
      invalid,
      readyCount,
    };
  }, [mappedPreview, skipDuplicates]);

  const missingRequiredMappings = useMemo(
    () => fields.filter((f) => f.required && !mapping[f.key]),
    [fields, mapping]
  );

  if (!isOpen) return null;

  const resetModal = () => {
    setStep("upload");
    setFileName("");
    setRawText("");
    setCsvHeaders([]);
    setParsedRows([]);
    setMapping({});
    setParseError("");
    setIsImporting(false);
    setImportResult(null);
  };

  const handleClose = () => {
    if (isImporting) return;
    resetModal();
    onClose?.();
  };

  const processCsvContent = (text, label = "pasted_data.csv") => {
    setParseError("");
    const result = parseCsvText(text);
    if (!result.headers.length || !result.rows.length) {
      setParseError(
        "CSV mein valid header aur kam se kam 1 data row honi chahiye."
      );
      return;
    }
    setFileName(label);
    setRawText(text);
    setCsvHeaders(result.headers);
    setParsedRows(result.rows);
    setMapping(autoMapHeaders(result.headers, fields));
    setStep("map");
  };

  const handleFileChange = (file) => {
    if (!file) return;
    if (
      !file.name.toLowerCase().endsWith(".csv") &&
      file.type !== "text/csv" &&
      file.type !== "application/vnd.ms-excel"
    ) {
      setParseError("Please upload a valid .csv file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      processCsvContent(String(ev.target?.result || ""), file.name);
    };
    reader.onerror = () => {
      setParseError("Could not read selected file. Please try again.");
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = () => {
    const headers = fields.map((f) => f.label);
    downloadCsvTemplate(sampleFilename, headers, sampleRows);
  };

  const handleConfirmImport = async () => {
    if (missingRequiredMappings.length > 0) {
      setParseError(
        `Please map required columns: ${missingRequiredMappings
          .map((f) => f.label)
          .join(", ")}`
      );
      return;
    }

    const eligible = mappedPreview.filter(r => r.isValid && (!skipDuplicates || !r.isDuplicate));
    const rowsToImport = eligible.map(r => r.data);

    if (rowsToImport.length === 0) {
      setParseError("No eligible rows to import (all rows invalid or skipped duplicates).");
      return;
    }

    setIsImporting(true);
    setParseError("");
    try {
      const res = await onImport({
        rows: rowsToImport,
        rowNumbers: eligible.map(r => r.rowIndex),
        skipDuplicates,
        clientSkippedDuplicates: skipDuplicates ? stats.duplicates : 0,
        clientInvalidCount: stats.invalid,
      });
      if (!Number.isInteger(res?.importedCount)) throw new Error("Import was not confirmed");
      setImportResult({
        importedCount: res.importedCount,
        skippedCount:
          (res?.skippedCount ?? 0) + (skipDuplicates ? stats.duplicates : 0),
        failedCount: (res?.failedCount ?? 0) + stats.invalid,
        modeLabel: res?.modeLabel || "Saved",
        note: res?.note || "",
      });
      setStep("done");
    } catch (err) {
      setParseError(err?.message || "Import failed. Please check rows and try again.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5">
      <div className="bg-[#FAF6EE] border border-[rgba(71,86,87,0.22)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0c1316] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                {title}
              </h2>
              <p className="text-[11px] text-slate-300/80">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isImporting}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close CSV import modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-5 py-2.5 bg-[#F5EDE1] border-b border-[rgba(71,86,87,0.14)] flex items-center justify-between text-[11px] font-semibold text-[#5A6E71] shrink-0">
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-full ${
                step === "upload"
                  ? "bg-[#D97706] text-white"
                  : "bg-[#2E7559]/15 text-[#2E7559]"
              }`}
            >
              1. Upload CSV
            </span>
            <ArrowRight className="w-3 h-3 opacity-50" />
            <span
              className={`px-2 py-0.5 rounded-full ${
                step === "map"
                  ? "bg-[#D97706] text-white"
                  : step === "done"
                  ? "bg-[#2E7559]/15 text-[#2E7559]"
                  : "bg-black/5"
              }`}
            >
              2. Map Columns & Preview
            </span>
            <ArrowRight className="w-3 h-3 opacity-50" />
            <span
              className={`px-2 py-0.5 rounded-full ${
                step === "done" ? "bg-[#2E7559] text-white" : "bg-black/5"
              }`}
            >
              3. Complete
            </span>
          </div>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="flex items-center gap-1 text-[#B45309] hover:text-[#92400E] underline underline-offset-2 font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            Download Sample CSV
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {parseError && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{parseError}</span>
            </div>
          )}

          {step === "upload" && (
            <div className="space-y-4">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) handleFileChange(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-7 text-center cursor-pointer transition-all ${
                  isDragging
                    ? "border-[#D97706] bg-amber-50/70"
                    : "border-[rgba(71,86,87,0.28)] bg-white/75 hover:border-[#D97706] hover:bg-amber-50/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-[#B45309] flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#1C2527]">
                  Drop your CSV file here, or{" "}
                  <span className="text-[#D97706] underline">browse</span>
                </p>
                <p className="text-xs text-[#5A6E71] mt-1">
                  Supports UTF-8 `.csv` files up to 500 rows per batch. Required:{" "}
                  {fields
                    .filter((f) => f.required)
                    .map((f) => f.label)
                    .join(", ")}
                </p>
              </div>

              {/* Paste CSV */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#1C2527]">
                    Or paste CSV text directly
                  </label>
                  {sampleRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const headers = fields.map((f) => f.label).join(",");
                        const lines = sampleRows.map((r) =>
                          r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
                        );
                        setRawText([headers, ...lines].join("\n"));
                      }}
                      className="text-[11px] font-semibold text-[#D97706] hover:underline flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      Fill Sample CSV
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`${fields.map((f) => f.label).join(",")}\n...`}
                  className="w-full rounded-xl border border-[rgba(71,86,87,0.22)] bg-white px-3.5 py-2.5 text-xs font-mono text-[#1C2527] focus:outline-none focus:ring-2 focus:ring-[#D97706]/40"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!rawText.trim()}
                    onClick={() => processCsvContent(rawText, "pasted_rows.csv")}
                    className="crm-btn-primary !py-2 !px-4 text-xs disabled:opacity-45 flex items-center gap-1.5"
                  >
                    <span>Parse & Map Columns</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === "map" && (
            <div className="space-y-4">
              {/* Summary Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white rounded-xl p-2.5 border border-[rgba(71,86,87,0.16)]">
                  <div className="text-[10px] font-bold uppercase text-[#5A6E71]">
                    File / Rows
                  </div>
                  <div className="text-sm font-extrabold text-[#1C2527] truncate">
                    {stats.total} rows
                  </div>
                </div>
                <div className="bg-emerald-50 rounded-xl p-2.5 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    Ready to Import
                  </div>
                  <div className="text-sm font-extrabold text-emerald-900">
                    {stats.readyCount}
                  </div>
                </div>
                <div className="bg-amber-50 rounded-xl p-2.5 border border-amber-200">
                  <div className="text-[10px] font-bold uppercase text-amber-700">
                    Duplicate Phones
                  </div>
                  <div className="text-sm font-extrabold text-amber-900">
                    {stats.duplicates}
                  </div>
                </div>
                <div className="bg-rose-50 rounded-xl p-2.5 border border-rose-200">
                  <div className="text-[10px] font-bold uppercase text-rose-700">
                    Missing Required
                  </div>
                  <div className="text-sm font-extrabold text-rose-900">
                    {stats.invalid}
                  </div>
                </div>
              </div>

              {/* Column Mapping */}
              <div className="bg-white rounded-xl border border-[rgba(71,86,87,0.18)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-[#1C2527] uppercase tracking-wide">
                      Column Auto-Mapping ({fileName})
                    </h3>
                    <p className="text-[11px] text-[#5A6E71]">
                      Verify each CRM field matches the correct column from your CSV.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#1C2527] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="rounded border-slate-300 text-[#D97706] focus:ring-[#D97706]"
                    />
                    Skip duplicate phones
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {fields.map((field) => (
                    <div
                      key={field.key}
                      className="flex items-center justify-between gap-2 bg-[#FAF6EE] px-3 py-2 rounded-lg border border-[rgba(71,86,87,0.14)]"
                    >
                      <div className="text-xs font-bold text-[#1C2527]">
                        {field.label}
                        {field.required && (
                          <span className="text-rose-600 ml-0.5">*</span>
                        )}
                      </div>
                      <select
                        value={mapping[field.key] || ""}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="text-xs rounded-md border border-[rgba(71,86,87,0.25)] bg-white px-2 py-1 max-w-[175px] text-[#1C2527]"
                      >
                        <option value="">-- Not Mapped --</option>
                        {csvHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview Table */}
              <div className="bg-white rounded-xl border border-[rgba(71,86,87,0.18)] overflow-hidden">
                <div className="px-3.5 py-2 bg-[#F5EDE1] border-b border-[rgba(71,86,87,0.14)] flex items-center justify-between text-[11px] font-bold text-[#1C2527]">
                  <span>Preview (first {Math.min(8, mappedPreview.length)} rows)</span>
                  <span className="text-[#5A6E71] font-medium">
                    Showing mapped output
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[#FAF6EE] text-[#5A6E71] border-b border-[rgba(71,86,87,0.12)]">
                      <tr>
                        <th className="py-2 px-3 font-bold">Row</th>
                        <th className="py-2 px-3 font-bold">Validation</th>
                        {fields.slice(0, 5).map((f) => (
                          <th key={f.key} className="py-2 px-3 font-bold">
                            {f.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[rgba(71,86,87,0.08)]">
                      {mappedPreview.slice(0, 8).map((row) => (
                        <tr key={row.rowIndex} className="hover:bg-[#FAF6EE]/60">
                          <td className="py-2 px-3 font-mono text-[#5A6E71]">
                            #{row.rowIndex}
                          </td>
                          <td className="py-2 px-3">
                            {!row.isValid ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                Invalid: {row.errors[0]}
                              </span>
                            ) : row.isDuplicate && skipDuplicates ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                Duplicate (Skip)
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Ready
                              </span>
                            )}
                          </td>
                          {fields.slice(0, 5).map((f) => (
                            <td
                              key={f.key}
                              className="py-2 px-3 text-[#1C2527] max-w-[160px] truncate"
                            >
                              {row.data[f.key] || (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {step === "done" && importResult && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-[#2E7559] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#1C2527]">
                  CSV Import Complete!
                </h3>
                <p className="text-xs text-[#5A6E71] mt-1">
                  {importResult.modeLabel}
                  {importResult.note ? ` — ${importResult.note}` : ""}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <div className="text-xl font-black text-emerald-800">
                    {importResult.importedCount}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700">
                    Imported
                  </div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <div className="text-xl font-black text-amber-800">
                    {importResult.skippedCount}
                  </div>
                  <div className="text-[11px] font-bold text-amber-700">
                    Skipped
                  </div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                  <div className="text-xl font-black text-rose-800">
                    {importResult.failedCount}
                  </div>
                  <div className="text-[11px] font-bold text-rose-700">
                    Invalid / Failed
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F5EDE1] border-t border-[rgba(71,86,87,0.16)] flex items-center justify-between shrink-0">
          {step === "upload" && (
            <>
              <span className="text-[11px] text-[#5A6E71]">
                Tip: Sample CSV download karke format check kar sakte hain.
              </span>
              <button
                type="button"
                onClick={handleClose}
                className="crm-btn-secondary !py-1.5 !px-3.5 text-xs"
              >
                Cancel
              </button>
            </>
          )}

          {step === "map" && (
            <>
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setStep("upload")}
                className="crm-btn-secondary !py-1.5 !px-3 text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Change File
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={handleClose}
                  className="crm-btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isImporting ||
                    stats.readyCount === 0 ||
                    missingRequiredMappings.length > 0
                  }
                  onClick={handleConfirmImport}
                  className="crm-btn-primary !py-1.5 !px-4 text-xs flex items-center gap-1.5 disabled:opacity-45"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      Import {stats.readyCount} Rows
                    </>
                  )}
                </button>
              </div>
            </>
          )}

          {step === "done" && (
            <>
              <button
                type="button"
                onClick={resetModal}
                className="crm-btn-secondary !py-1.5 !px-3.5 text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Import Another File
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="crm-btn-primary !py-1.5 !px-4 text-xs"
              >
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
