"use client";

import { useEffect, useState } from "react";
import { KNOWN_DOCTOR_SPECIALTIES } from "@/lib/doctorSpecialties";

let loaded: string[] | null = null;

/** Specialties that have at least one doctor, so empty choices are never offered. */
export function useDoctorSpecialties(): string[] {
  const [list, setList] = useState<string[]>(KNOWN_DOCTOR_SPECIALTIES);
  useEffect(() => {
    if (loaded) {
      setList(loaded);
      return;
    }
    let alive = true;
    fetch("/api/doctors/specialties")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { specialties?: string[] } | null) => {
        if (!d?.specialties?.length) return;
        loaded = d.specialties;
        if (alive) setList(d.specialties);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return list;
}
