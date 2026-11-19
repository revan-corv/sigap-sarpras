import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import { getStaffManagementData } from "./actions";
import AkunClient from "./akun-client";

export const metadata = {
  title: "Kelola akun petugas | SIGAP SARPRAS Bangkalan",
  description: "Pengelolaan akun petugas dan log audit Perpustakaan Daerah Bangkalan",
};

export default async function AkunPage() {
  const staff = await getStaffSession();
  if (!staff) {
    redirect("/login");
  }

  const initialData = await getStaffManagementData();

  return <AkunClient initialData={initialData} />;
}

