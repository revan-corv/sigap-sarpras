import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import { getSarprasData } from "./actions";
import SarprasClient from "./sarpras-client";

export const metadata = {
  title: "Kelola sarana & prasarana | SIGAP SARPRAS Bangkalan",
  description: "Pengelolaan master data lokasi dan kategori sarpras Perpustakaan Daerah Bangkalan",
};

export default async function SarprasPage(props: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const staff = await getStaffSession();
  if (!staff) {
    redirect("/login");
  }

  // Hanya Administrator yang berhak mengelola master lokasi & kategori
  if (staff.role !== "admin") {
    redirect("/dashboard");
  }

  const searchParams = props.searchParams ? await props.searchParams : undefined;
  const initialTab = searchParams?.tab === "kategori" ? "kategori" : "lokasi";

  const initialData = await getSarprasData();

  return <SarprasClient initialData={initialData} staff={staff} initialTab={initialTab} />;
}
