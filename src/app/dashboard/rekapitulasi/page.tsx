import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import { getRekapitulasiData } from "./actions";
import RekapitulasiClient from "./rekapitulasi-client";

export const metadata = {
  title: "Laporan Rekapitulasi Berkala | SIGAP SARPRAS Bangkalan",
  description:
    "Laporan rekapitulasi berkala pengaduan dan perbaikan sarana prasarana untuk pimpinan Perpustakaan Daerah Kabupaten Bangkalan",
};

export default async function RekapitulasiPage() {
  const staff = await getStaffSession();
  if (!staff) {
    redirect("/login");
  }

  const initialData = await getRekapitulasiData();

  return <RekapitulasiClient initialData={initialData} staff={staff} />;
}
