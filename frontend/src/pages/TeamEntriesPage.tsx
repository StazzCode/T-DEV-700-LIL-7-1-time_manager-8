import { useState } from 'react'
import { listTeams } from '../api/teams'
import { Field } from '../components/Field'
import { SelectField } from '../components/SelectField'
import { TeamEntries } from '../components/TeamEntries'
import { addDays, parisDay, weekStart } from '../lib/paris'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

export function TeamEntriesPage() {
  usePageTitle('Pointages des équipes')
  const [today] = useState(() => parisDay(Date.now()))
  const [from, setFrom] = useState(() => addDays(weekStart(today), -7))
  const [to, setTo] = useState(today)
  const [teamId, setTeamId] = useState('')
  const teams = useResource('teams:filter', () => listTeams({ pageSize: 100 }))
  const invalid = Boolean(from && to && from > to)
  const filters = { teamId, from, to }

  return (
    <div className="stack">
      <h1>Pointages des équipes</h1>
      <div className="filters">
        <Field label="Du" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} />
        <Field
          label="Au"
          type="date"
          value={to}
          error={invalid ? 'La fin doit être après le début.' : undefined}
          onChange={(e) => setTo(e.target.value)}
        />
        <SelectField label="Équipe" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          <option value="">Toutes mes équipes</option>
          {teams.data?.data.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </SelectField>
      </div>
      {!invalid && <TeamEntries key={JSON.stringify(filters)} filters={filters} />}
    </div>
  )
}
