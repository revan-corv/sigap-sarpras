import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth";
import HomeClient from "./home-client";

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <HomeClient nonce={nonce} currentUser={user} />;
}
