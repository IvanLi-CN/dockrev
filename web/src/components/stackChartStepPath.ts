export type StepPoint = { x: number; y: number }

type StepCommand =
  | { kind: 'H'; x: number; from: StepPoint; to: StepPoint }
  | { kind: 'V'; y: number; from: StepPoint; to: StepPoint }
  | { kind: 'Q'; cx: number; cy: number; x: number; y: number; from: StepPoint; to: StepPoint }

function formatNumber(value: number): string {
  return value.toFixed(2)
}

function traceStepCommands(points: StepPoint[], rounded: boolean): StepCommand[] {
  const [first] = points
  if (!first) return []
  const commands: StepCommand[] = []
  let current: StepPoint = first
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!
    const point = points[index]!
    const verticalDelta = point.y - previous.y
    const availableHorizontal = Math.max(0, point.x - current.x)
    const nextPoint = points[index + 1]
    const nextHorizontal = nextPoint ? Math.max(0, nextPoint.x - point.x) : 0
    const entryRadius = rounded
      ? Math.min(3, availableHorizontal / 2, Math.abs(verticalDelta) / 2)
      : 0
    const exitRadius = nextPoint ? Math.min(entryRadius, nextHorizontal / 2) : 0
    if (entryRadius > 0) {
      const verticalDirection = verticalDelta > 0 ? 1 : -1
      const horizontalEnd = { x: point.x - entryRadius, y: current.y }
      commands.push({ kind: 'H', x: horizontalEnd.x, from: current, to: horizontalEnd })
      const entryEnd = { x: point.x, y: previous.y + verticalDirection * entryRadius }
      commands.push({
        kind: 'Q',
        cx: point.x,
        cy: previous.y,
        x: entryEnd.x,
        y: entryEnd.y,
        from: horizontalEnd,
        to: entryEnd,
      })
      const verticalEnd = { x: point.x, y: point.y - verticalDirection * exitRadius }
      commands.push({ kind: 'V', y: verticalEnd.y, from: entryEnd, to: verticalEnd })
      current = verticalEnd
      if (exitRadius > 0) {
        const exitEnd = { x: point.x + exitRadius, y: point.y }
        commands.push({
          kind: 'Q',
          cx: point.x,
          cy: point.y,
          x: exitEnd.x,
          y: exitEnd.y,
          from: verticalEnd,
          to: exitEnd,
        })
        current = exitEnd
      }
      continue
    }
    const horizontalEnd = { x: point.x, y: current.y }
    commands.push({ kind: 'H', x: horizontalEnd.x, from: current, to: horizontalEnd })
    const verticalEnd = { x: point.x, y: point.y }
    commands.push({ kind: 'V', y: verticalEnd.y, from: horizontalEnd, to: verticalEnd })
    current = verticalEnd
  }
  return commands
}

function renderStepCommands(
  commands: StepCommand[],
  start: StepPoint,
  reversed: boolean,
): string {
  let path = reversed ? '' : `M ${formatNumber(start.x)} ${formatNumber(start.y)}`
  const ordered = reversed ? [...commands].reverse() : commands
  for (const command of ordered) {
    if (reversed) {
      if (command.kind === 'H') path += ` H ${formatNumber(command.from.x)}`
      else if (command.kind === 'V') path += ` V ${formatNumber(command.from.y)}`
      else {
        path += ` Q ${formatNumber(command.cx)} ${formatNumber(command.cy)} ${formatNumber(command.from.x)} ${formatNumber(command.from.y)}`
      }
      continue
    }
    if (command.kind === 'H') path += ` H ${formatNumber(command.x)}`
    else if (command.kind === 'V') path += ` V ${formatNumber(command.y)}`
    else path += ` Q ${formatNumber(command.cx)} ${formatNumber(command.cy)} ${formatNumber(command.x)} ${formatNumber(command.y)}`
  }
  return path
}

export function buildStepPath(points: StepPoint[], rounded: boolean): string {
  if (!points.length) return ''
  return renderStepCommands(traceStepCommands(points, rounded), points[0]!, false)
}

export function buildStepAreaPath(upper: StepPoint[], lower: StepPoint[], rounded: boolean): string {
  if (!upper.length || upper.length !== lower.length) return ''
  const lastIndex = upper.length - 1
  const upperCommands = traceStepCommands(upper, rounded)
  const lowerCommands = traceStepCommands(lower, rounded)
  let path = renderStepCommands(upperCommands, upper[0]!, false)
  path += ` V ${formatNumber(lower[lastIndex]!.y)}`
  path += renderStepCommands(lowerCommands, lower[0]!, true)
  return `${path} Z`
}
