"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CourseBatchesSection } from "./CourseBatchesSection";
import { StudentTable } from "./StudentTable";

const STATUS_TABS = [
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "dropped", label: "Dropped" },
  { key: "all", label: "All" },
];

export function StudentsDirectoryClient({
  initialStudents = [],
  initialBatches = [],
  courses = [],
  canEdit = false,
  totalStudents = 0,
  limit = 100,
  offset = 0,
  statusFilter = "active",
}) {
  const router = useRouter();
  const [selectedCourse, setSelectedCourse] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");

  const lastUpdated = new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const handleRefresh = () => {
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Course Batches Section with Cards and Create Batch button */}
      <CourseBatchesSection
        batches={initialBatches}
        courses={courses}
        activeBatchId={selectedBatchId}
        canEdit={canEdit}
        onSelectBatch={(batchId) => {
          setSelectedBatchId(batchId);
          if (batchId) {
            const matchedBatch = initialBatches.find((b) => b.id === batchId);
            if (matchedBatch) {
              setSelectedCourse(matchedBatch.courseName);
            }
          }
        }}
        onBatchCreated={handleRefresh}
      />

      {/* Student Table with Filters and Custom Assignment Actions */}
      <div className="card overflow-hidden">
        <div className="bg-muted/30 px-4 py-2.5 border-b border-border flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() =>
                    router.push(`?status=${tab.key}&limit=${limit}&offset=0`)
                  }
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-muted-foreground">
              Total Students: {totalStudents}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Last Updated: {lastUpdated}
            </span>
          </div>
        </div>
        <StudentTable
          students={initialStudents}
          batches={initialBatches}
          courses={courses}
          selectedCourse={selectedCourse}
          setSelectedCourse={setSelectedCourse}
          selectedBatchId={selectedBatchId}
          setSelectedBatchId={setSelectedBatchId}
          onStudentUpdated={handleRefresh}
          canEdit={canEdit}
          totalStudents={totalStudents}
          limit={Number(limit)}
          offset={Number(offset)}
          statusFilter={statusFilter}
        />
      </div>
    </div>
  );
}
