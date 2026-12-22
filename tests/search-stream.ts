export function searchResponse(count: number, handoff?: string) {
  const events: unknown[] = []
  function item(index: number, value: object, delta?: object) {
    events.push({
      type: "response.output_item.added",
      output_index: index,
      item: { ...value, status: "in_progress" },
    })
    if (delta) events.push(delta)
    events.push({
      type: "response.output_item.done",
      output_index: index,
      item: { ...value, status: "completed" },
    })
  }
  const url = "https://example.org/news"
  for (let i = 0; i < count; i++) {
    item(i, {
      type: "web_search_call",
      id: `ws_${count}_${i}`,
      action: {
        type: "search",
        query: "news",
        sources: [{ type: "url", url }],
      },
    })
  }
  if (handoff) {
    const args = JSON.stringify({ botId: handoff, reason: "Research" })
    item(
      count,
      {
        type: "function_call",
        id: `fc_${count}`,
        call_id: `call_${count}`,
        name: "handoff",
        arguments: args,
      },
      {
        type: "response.function_call_arguments.delta",
        item_id: `fc_${count}`,
        output_index: count,
        delta: args,
      }
    )
  } else {
    const message = { type: "message", id: "msg_answer" }
    events.push(
      {
        type: "response.output_item.added",
        output_index: count,
        item: message,
      },
      {
        type: "response.output_text.delta",
        item_id: message.id,
        output_index: count,
        delta: "News.",
      },
      {
        type: "response.output_text.annotation.added",
        annotation: {
          type: "url_citation",
          start_index: 0,
          end_index: 5,
          url,
          title: "News",
        },
      },
      { type: "response.output_item.done", output_index: count, item: message }
    )
  }
  events.push({
    type: "response.completed",
    response: { usage: { input_tokens: 10, output_tokens: 10 } },
  })
  return new Response(
    events.map((event) => "data: " + JSON.stringify(event) + "\n\n").join(""),
    { headers: { "content-type": "text/event-stream" } }
  )
}
