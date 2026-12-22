import { SignIn } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { hireRedirect } from "@/lib/starters"

export const metadata: Metadata = { title: "Sign in" }

export default async function SignInPage(
  props: PageProps<"/sign-in/[[...sign-in]]">
) {
  const [{ hire }, { userId }] = await Promise.all([props.searchParams, auth()])
  const target = hireRedirect("/sign-in", hire, userId !== null)
  if (target) redirect(target)

  return <SignIn />
}
