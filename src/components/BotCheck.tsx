import { useEffect, useRef, useState } from 'react';
import { drawBotCheck } from '../lib/turnstile';

/** The bot check. A token works once: change this component's key to get another. */
export default function BotCheck({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => drawBotCheck(box.current!, siteKey, onToken, setFailed), [siteKey, onToken]);

  return (
    <div>
      <div ref={box} />
      {failed && <p className="msg err" role="alert">The bot check did not finish. If you block scripts, allow challenges.cloudflare.com, then reload the page.</p>}
    </div>
  );
}
