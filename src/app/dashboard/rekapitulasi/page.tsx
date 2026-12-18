import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import { getRekapitulasiData } from "./actions";
import RekapitulasiClient from "./rekapitulasi-client";

export const metadata = {
  title: "Laporan Rekapitulasi Berkala | SIGAP SARPRAS Bangkalan",
  description:
    "Laporan rekapitulasi berkala dan per item pengaduan dan perbaikan sarana prasarana untuk pimpinan Perpustakaan Daerah Kabupaten Bangkalan",
};

export default async function RekapitulasiPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; id?: string }>;
}) {
  const staff = await getStaffSession();
  if (!staff) {
    redirect("/login");
  }

  const [initialData, params] = await Promise.all([
    getRekapitulasiData(),
    searchParams,
  ]);

  const initialMode = params.mode === "item" ? "item" : "periode";
  const parsedId = params.id ? Number(params.id) : null;
  const initialItemId =
    parsedId && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  return (
    <RekapitulasiClient
      initialData={initialData}
      staff={staff}
      initialMode={initialMode}
      initialItemId={initialItemId}
    />
  );
}
