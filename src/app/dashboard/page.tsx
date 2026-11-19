import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import { getDashboardData } from "./actions";
import DashboardClient from "@/app/dashboard/dashboard-client";

export const metadata = {
  title: "Dashboard Petugas | SIGAP SARPRAS Bangkalan",
  description: "Panel pengelolaan laporan dan perbaikan sarana prasarana Perpustakaan Bangkalan",
};

export default async function DashboardPage() {
  const staff = await getStaffSession();
  if (!staff) {
    redirect("/login");
  }

  const initialData = await getDashboardData();

  return <DashboardClient staff={staff} initialData={initialData} />;
}
