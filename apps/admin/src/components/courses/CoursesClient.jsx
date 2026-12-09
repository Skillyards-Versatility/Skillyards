"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BookOpen,
  Plus,
  Pencil,
  Loader2,
  X,
  Clock,
  IndianRupee,
  Archive,
  RotateCcw,
} from "lucide-react";
import { createCourse, updateCourse } from "@/actions/course";

const CATEGORIES = [
  { key: "OJT", label: "OJT (On-Job Training)" },
  { key: "OJD", label: "OJD (On-Job Degree)" },
  { key: "SHORT_TERM", label: "Short Term Course" },
];

const CATEGORY_BADGE = {
  OJT: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  OJD: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  SHORT_TERM:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
};

export function CoursesClient({ initialCourses = [], canEdit = false }) {
  const router = useRouter();
  const [courses, setCourses] = useState(initialCourses);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const [form, setForm] = useState({
    name: "",
    category: "OJT",
    defaultFee: "",
    durationMonths: "",
  });

  const openCreate = () => {
    setEditingCourse(null);
    setForm({ name: "", category: "OJT", defaultFee: "", durationMonths: "" });
    setModalOpen(true);
  };

  const openEdit = (course) => {
    setEditingCourse(course);
    setForm({
      name: course.name || "",
      category: course.category || "OJT",
      defaultFee:
        course.defaultFee !== null && course.defaultFee !== undefined
          ? String(course.defaultFee)
          : "",
      durationMonths:
        course.durationMonths !== null && course.durationMonths !== undefined
          ? String(course.durationMonths)
          : "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Course name is required");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        defaultFee: form.defaultFee === "" ? null : Number(form.defaultFee),
        durationMonths:
          form.durationMonths === "" ? null : Number(form.durationMonths),
      };

      if (editingCourse) {
        const updated = await updateCourse(editingCourse.id, payload);
        setCourses((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
        toast.success("Course updated");
      } else {
        const created = await createCourse(payload);
        setCourses((prev) => [...prev, created]);
        toast.success(`Course "${created.displayName}" created`);
      }
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err.message || "Failed to save course");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (course) => {
    setTogglingId(course.id);
    try {
      const updated = await updateCourse(course.id, {
        isActive: !course.isActive,
      });
      setCourses((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      toast.success(updated.isActive ? "Course activated" : "Course archived");
      router.refresh();
    } catch (err) {
      toast.error(err.message || "Failed to update course");
    } finally {
      setTogglingId(null);
    }
  };

  const filtered = courses.filter((c) =>
    categoryFilter === "ALL" ? true : c.category === categoryFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-primary" />
            Courses
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create and manage OJT, OJD, and Short Term courses across enrollment
            and batches.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-bold bg-primary text-primary-foreground hover:opacity-90 rounded-lg transition-opacity cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Create Course
          </button>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "ALL", label: "All Courses" },
          { key: "OJT", label: "OJT" },
          { key: "OJD", label: "OJD" },
          { key: "SHORT_TERM", label: "Short Term" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setCategoryFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              categoryFilter === tab.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Courses Grid */}
      {filtered.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted-foreground">
          No courses found in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((course) => (
            <div
              key={course.id}
              className={`card p-5 flex flex-col justify-between gap-4 ${
                !course.isActive ? "opacity-60" : ""
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide ${
                      CATEGORY_BADGE[course.category] ||
                      "bg-muted text-muted-foreground"
                    }`}
                  >
                    {course.category === "SHORT_TERM"
                      ? "Short Term"
                      : course.category}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      course.isActive
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {course.isActive ? "Active" : "Archived"}
                  </span>
                </div>

                <h3 className="text-base font-bold text-foreground">
                  {course.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {course.displayName}
                </p>

                <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-muted-foreground">
                  {course.defaultFee !== null &&
                    course.defaultFee !== undefined && (
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <IndianRupee className="w-3.5 h-3.5 text-primary" />
                        {Number(course.defaultFee).toLocaleString()}
                      </span>
                    )}
                  {course.durationMonths && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      {course.durationMonths} mo
                    </span>
                  )}
                </div>
              </div>

              {canEdit && (
                <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(course)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-primary" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === course.id}
                    onClick={() => handleToggleActive(course)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {togglingId === course.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : course.isActive ? (
                      <Archive className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    {course.isActive ? "Archive" : "Activate"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground">
                {editingCourse ? "Edit Course" : "Create New Course"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, category: e.target.value }))
                  }
                  className="input text-sm"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                  Course Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="e.g. Data Analytics, Python Bootcamp..."
                  className="input text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Default Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.defaultFee}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        defaultFee: e.target.value,
                      }))
                    }
                    placeholder="Optional"
                    className="input text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Duration (Months)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={form.durationMonths}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        durationMonths: e.target.value,
                      }))
                    }
                    placeholder="Optional"
                    className="input text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold border border-border rounded-lg hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-primary text-primary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingCourse ? "Save Changes" : "Create Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
