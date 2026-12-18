"use client";
import { PhoneHome } from "@/components/PhoneHome";
import { WorkspaceDashboard } from "@/components/WorkspaceDashboard";
import { usePhone } from "@/lib/usePhone";

export default function Home() {
  return usePhone() ? <PhoneHome /> : <WorkspaceDashboard />;
}
