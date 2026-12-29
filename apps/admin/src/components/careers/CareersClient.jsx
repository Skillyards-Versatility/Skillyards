"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Briefcase,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  X,
  Users,
  FileText,
  ExternalLink,
  MapPin,
  Calendar,
} from "lucide-react";
import {
  createJobPosting,
  updateJobPosting,
  deleteJobPosting,
  updateJobApplication,
} from "@/actions/career";

const STATUS_STYLES = {
  NEW: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  REVIEWING: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  SHORTLISTED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300",
  HIRED: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
};

const EMPTY_FORM = {
  title: "",
  slug: "",
  department: "Academics",
  employmentType: "Full-Time",
  location: "Agra, Uttar Pradesh",
  experienceMin: "0",
  experienceMax: "2",
  salaryMin: "",
  salaryMax: "",
  description: "",
  responsibilities: "",
  requirements: "",
  skills: "",
  applyDeadline: "",
  isActive: true,
};

export function CareersClient({ initialJobs = [], initialApplications = [] }) {
  const router = useRouter();
  const [tab, setTab] = useState("jobs");
  const [jobs, setJobs] = useState(initialJobs);
  const [applications, setApplications] = useState(initialApplications);
  const [jobFilter, setJobFilter] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const openCreate = () => {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (job) => {
    setEditingJob(job);
    setForm({
      title: job.title || "",
      slug: job.slug || "",
      department: job.department || "Academics",
      employmentType: job.employmentType || "Full-Time",
      location: job.location || "Agra, Uttar Pradesh",
      experienceMin: job.experienceMin ?? "",
      experienceMax: job.experienceMax ?? "",
      salaryMin: job.salaryMin ?? "",
      salaryMax: job.salaryMax ?? "",
      description: job.description || "",
      responsibilities: job.responsibilities || "",
      requirements: job.requirements || "",
      skills: job.skills || "",
      applyDeadline: job.applyDeadline
        ? new Date(job.applyDeadline).toISOString().slice(0, 10)
        : "",
      isActive: job.isActive ?? true,
    });
    setModalOpen(true);
  };

  async function handleSaveJob(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        department: form.department,
        employmentType: form.employmentType,
        location: form.location,
        experienceMin: form.experienceMin !== "" ? Number(form.experienceMin) : 0,
        experienceMax: form.experienceMax !== "" ? Number(form.experienceMax) : null,
        salaryMin: form.salaryMin !== "" ? Number(form.salaryMin) : null,
        salaryMax: form.salaryMax !== "" ? Number(form.salaryMax) : null,
        description: form.description,
        responsibilities: form.responsibilities || null,
        requirements: form.requirements || null,
        skills: form.skills || null,
        applyDeadline: form.applyDeadline || null,
        isActive: form.isActive,
      };

      if (editingJob) {
        const updated = await updateJobPosting(editingJob.id, payload);
        setJobs((prev) =>
          prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j)),
        );
        toast.success("Job posting updated");
      } else {
        const created = await createJobPosting(payload);
        setJobs((prev) => [{ ...created, applicantCount: 0 }, ...prev]);
        toast.success("Job posting created");
      }
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteJob(job) {
    if (!confirm(`Delete "${job.title}" and all its applications?`)) return;
    try {
      await deleteJobPosting(job.id);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      setApplications((prev) => prev.filter((a) => a.jobId !== job.id));
      toast.success("Job deleted");
      router.refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleToggleActive(job) {
    try {
      const updated = await updateJobPosting(job.id, { isActive: !job.isActive });
      setJobs((prev) =>
        prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j)),
      );
      toast.success(updated.isActive ? "Job activated" : "Job paused");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleStatusChange(appId, status) {
    try {
      const updated = await updateJobApplication(appId, { status });
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status: updated.status } : a)),
      );
      toast.success(`Status updated to ${status}`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const filteredApps =
    jobFilter === "ALL"
      ? applications
      : jobFilter === "OPEN"
        ? applications.filter((a) => !a.jobId)
        : applications.filter((a) => a.jobId === jobFilter);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-primary" />
            Careers &amp; Hiring
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage open job postings and review candidate applications.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Post New Job
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b pb-2">
        <button
          onClick={() => setTab("jobs")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "jobs"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          <Briefcase className="w-4 h-4" /> Job Postings ({jobs.length})
        </button>
        <button
          onClick={() => setTab("applications")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "applications"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          <Users className="w-4 h-4" /> Applications ({applications.length})
        </button>
      </div>

      {tab === "jobs" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {jobs.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed p-10 text-center text-muted-foreground">
              No job postings yet. Click &ldquo;Post New Job&rdquo; to publish your first role.
            </div>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border bg-card p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-base leading-snug">
                      {job.title}
                    </h3>
                    <button
                      onClick={() => handleToggleActive(job)}
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium cursor-pointer ${
                        job.isActive
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {job.isActive ? "Active" : "Paused"}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {job.department} • {job.employmentType}
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {job.location}
                    </span>
                    {job.applyDeadline && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />{" "}
                        {new Date(job.applyDeadline).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t pt-3 text-xs">
                  <button
                    onClick={() => {
                      setJobFilter(job.id);
                      setTab("applications");
                    }}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    {job.applicantCount || 0} applicant(s)
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEdit(job)}
                      className="p-1.5 rounded-md hover:bg-muted cursor-pointer"
                      title="Edit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteJob(job)}
                      className="p-1.5 rounded-md hover:bg-red-50 text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
              className="rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="ALL">All Jobs ({applications.length})</option>
              <option value="OPEN">
                Open Applications ({applications.filter((a) => !a.jobId).length})
              </option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Experience</th>
                  <th className="px-4 py-3">Resume</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredApps.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No applications found.
                    </td>
                  </tr>
                ) : (
                  filteredApps.map((app) => (
                    <tr key={app.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {app.firstName} {app.lastName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {app.email} • {app.phone}
                        </div>
                        {app.portfolio && (
                          <a
                            href={app.portfolio}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5"
                          >
                            Portfolio <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {app.jobId ? (
                          <>
                            <div className="font-medium">{app.jobTitle || "—"}</div>
                            <div className="text-xs text-muted-foreground">
                              {app.jobDepartment}
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              Open Application
                            </span>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {app.desiredRole || "General"}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div>{app.experience}</div>
                        {app.location && (
                          <div className="text-muted-foreground">{app.location}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`/files/${app.resumeKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          <FileText className="w-3.5 h-3.5 text-primary" /> PDF
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={app.status}
                          onChange={(e) => handleStatusChange(app.id, e.target.value)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold border-0 cursor-pointer ${
                            STATUS_STYLES[app.status] || ""
                          }`}
                        >
                          {Object.keys(STATUS_STYLES).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border bg-background p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b">
              <h2 className="text-lg font-semibold">
                {editingJob ? "Edit Job Posting" : "Post New Job"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md hover:bg-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveJob} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium">Job Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Full-Stack Trainer"
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Slug (optional)</label>
                  <input
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="auto-generated-from-title"
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Department *</label>
                  <input
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Employment Type</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) =>
                      setForm({ ...form, employmentType: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  >
                    <option>Full-Time</option>
                    <option>Part-Time</option>
                    <option>Internship</option>
                    <option>Contract</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Location *</label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Apply Deadline</label>
                  <input
                    type="date"
                    value={form.applyDeadline}
                    onChange={(e) =>
                      setForm({ ...form, applyDeadline: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Min Exp (yrs)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.experienceMin}
                    onChange={(e) =>
                      setForm({ ...form, experienceMin: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Max Exp (yrs)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.experienceMax}
                    onChange={(e) =>
                      setForm({ ...form, experienceMax: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium">
                  Description * (HTML supported)
                </label>
                <textarea
                  required
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium">
                  Responsibilities (HTML supported)
                </label>
                <textarea
                  rows={3}
                  value={form.responsibilities}
                  onChange={(e) =>
                    setForm({ ...form, responsibilities: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium">
                  Requirements (HTML supported)
                </label>
                <textarea
                  rows={3}
                  value={form.requirements}
                  onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium">Skills (comma separated)</label>
                <input
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  placeholder="React, Node.js, Mentoring"
                  className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Publish immediately (Active)
              </label>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border px-4 py-2 text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingJob ? "Save Changes" : "Publish Job"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
