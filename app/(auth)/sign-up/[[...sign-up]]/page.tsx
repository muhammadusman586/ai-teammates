import { SignUp } from "@clerk/nextjs"
import { auth } from "@clerk/nextjs/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { hireRedirect } from "@/lib/starters"

export const metadata: Metadata = { title: "Sign up" }

export default async function SignUpPage(
  props: PageProps<"/sign-up/[[...sign-up]]">
) {
  const [{ hire }, { userId }] = await Promise.all([props.searchParams, auth()])
  const target = hireRedirect("/sign-up", hire, userId !== null)
  if (target) redirect(target)

  return <SignUp />
}
