// Console greeting (US-79.2): the house logo in ASCII and a bug report line, on every page load.
const LOGO = String.raw`
   _.-'''-._      LEGENDARY
  /  \ | /  \       SHOTS
 |  --( )--  |
  \  / | \  /
   '-.___.-'`

export function greet({ log, line }: { log: (message: string) => void; line: string }) {
  log(`${LOGO}\n\n${line}`)
}
