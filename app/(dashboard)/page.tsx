import { redirect } from "next/navigation"

import { FirstTeammate } from "./_components/first-teammate"
import { HireTeammate } from "./_components/hire-teammate"
import { ReturningHome } from "./_components/returning-home"
import { getHome } from "./data"
import { findTeammate } from "@/lib/starters"

export default async function Page(props: PageProps<"/">) {
  const [{ hire }, home] = await Promise.all([props.searchParams, getHome()])
  const teammate = findTeammate(hire)
  if (hire !== undefined && !teammate) redirect("/")

  return (
    <>
      {home.team.length === 0 ? <FirstTeammate /> : <ReturningHome {...home} />}
      <HireTeammate teammate={teammate} />
    </>
  )
}
