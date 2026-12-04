"use client";

import { useState } from "react";
import { newRole, sortRoles, type Role } from "@/lib/engine/career";
import { useCareer } from "@/lib/store";
import { Field, Modal, toast } from "@/components/ui";

/** Add or edit a role. New achievements can be entered one per line. */
export function RoleForm({ open, onClose, role }: { open: boolean; onClose: () => void; role?: Role }) {
  const setLibrary = useCareer((s) => s.setLibrary);
  const [title, setTitle] = useState(role?.title ?? "");
  const [company, setCompany] = useState(role?.company ?? "");
  const [location, setLocation] = useState(role?.location ?? "");
  const [start, setStart] = useState(role?.start ?? "");
  const [end, setEnd] = useState(role?.end ?? "");
  const [bullets, setBullets] = useState("");

  const save = () => {
    const lines = bullets.split("\n").map((l) => l.trim()).filter(Boolean);
    setLibrary((lib) => {
      if (role) {
        return {
          ...lib,
          roles: sortRoles(
            lib.roles.map((r) => (r.id === role.id ? { ...r, title, company, location, start, end, achievements: [...r.achievements, ...newRole({}, lines, "manual").achievements] } : r)),
          ),
        };
      }
      return { ...lib, roles: sortRoles([...lib.roles, newRole({ title, company, location, start, end }, lines, "manual")]) };
    });
    toast(role ? "Role updated" : "Role added to your career library");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={role ? "Edit role" : "Add a role"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Job title" value={title} onChange={setTitle} placeholder="e.g. Operations Analyst" />
        <Field label="Company" value={company} onChange={setCompany} placeholder="e.g. Summit Freight" />
        <Field label="Start" value={start} onChange={setStart} placeholder="Mar 2021" />
        <Field label="End" value={end} onChange={setEnd} placeholder="Present" />
        <Field label="Location (optional)" value={location} onChange={setLocation} className="sm:col-span-2" />
        <label className="block sm:col-span-2">
          <span className="label">{role ? "Add achievements (one per line)" : "What did you do there? One achievement per line"}</span>
          <textarea className="input min-h-32" value={bullets} onChange={(e) => setBullets(e.target.value)} placeholder={"Reduced month-end reporting time from 3 days to 4 hours\nTrained 12 new staff on the reporting tools"} />
          <span className="mt-1 block text-xs text-muted">Start with what you did, then the result. Numbers help: time saved, people, money, percentages.</span>
        </label>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={!title.trim() && !company.trim()} onClick={save}>
          {role ? "Save" : "Add role"}
        </button>
      </div>
    </Modal>
  );
}
