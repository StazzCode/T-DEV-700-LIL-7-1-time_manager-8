type RecentEventProps = {
  title: string
  description: string
}

export function RecentEvent({ title, description }: RecentEventProps) {
  return (
    <section className="recent-event" aria-labelledby="recent-event-title" role="status">
      <h2 id="recent-event-title" className="recent-event__title">
        {title}
      </h2>
      <p className="recent-event__description">{description}</p>
    </section>
  )
}
