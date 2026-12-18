/** Runs the plot search apart from the page. The data file loads at the first search. */
import { findPlots, type FindInput } from '../site/finder'
import { loadOpenGround, type OpenGround } from '../site/openGround'

let ground: Promise<OpenGround> | null = null

self.onmessage = async (event: MessageEvent<{ id: number; url: string; input: FindInput }>) => {
  const { id, url, input } = event.data
  try {
    ground ??= loadOpenGround(url)
    self.postMessage({ id, found: findPlots(input, await ground) })
  } catch (error) {
    ground = null
    console.error(error)
    self.postMessage({ id, found: null })
  }
}
