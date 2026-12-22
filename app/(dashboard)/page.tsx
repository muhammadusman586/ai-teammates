import { FirstTeammate } from "./_components/first-teammate"
import { ReturningHome } from "./_components/returning-home"
import { getHome } from "./data"

export default async function Page() {
  const home = await getHome()

  return home.team.length === 0 ? (
    <FirstTeammate />
  ) : (
    <ReturningHome {...home} />
  )
}
