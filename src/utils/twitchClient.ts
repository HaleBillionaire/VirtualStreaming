import type { ChatMessage } from '../types/vtuber';

/**
 * Anonymous read-only Twitch IRC WebSocket client (zero OAuth required).
 */
export class TwitchChatClient {
  private ws: WebSocket | null = null;
  private channel = '';
  private onMessage: (msg: ChatMessage) => void;
  private onStatus: (status: 'disconnected' | 'connecting' | 'connected' | 'error', note?: string) => void;

  constructor(
    onMessage: (msg: ChatMessage) => void,
    onStatus: (status: 'disconnected' | 'connecting' | 'connected' | 'error', note?: string) => void
  ) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect(rawChannel: string) {
    this.disconnect();
    const cleaned = rawChannel.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_]/g, '');
    if (!cleaned) {
      this.onStatus('error', 'Enter a valid Twitch channel name.');
      return;
    }
    this.channel = cleaned;
    this.onStatus('connecting', `Connecting to #${cleaned}...`);

    try {
      const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      this.ws = ws;

      ws.onopen = () => {
        const nick = `justinfan${Math.floor(10000 + Math.random() * 89999)}`;
        ws.send('CAP REQ :twitch.tv/tags');
        ws.send('PASS SCHMOOPIIE');
        ws.send(`NICK ${nick}`);
        ws.send(`JOIN #${this.channel}`);
        this.onStatus('connected', `Reading #${this.channel}`);
      };

      ws.onmessage = (event) => {
        const lines = String(event.data).split('\r\n');
        for (const line of lines) {
          if (!line) continue;
          if (line.startsWith('PING ')) {
            ws.send(`PONG ${line.slice(5)}`);
            continue;
          }
          if (line.includes(' PRIVMSG ')) {
            const parsed = this.parsePrivMsg(line);
            if (parsed) this.onMessage(parsed);
          }
        }
      };

      ws.onerror = () => {
        this.onStatus('error', 'Unable to connect to Twitch chat.');
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
          this.onStatus('disconnected');
        }
      };
    } catch {
      this.onStatus('error', 'WebSocket blocked or unavailable.');
    }
  }

  disconnect() {
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.close();
      } catch {
        // ignore close errors
      }
    }
    this.onStatus('disconnected');
  }

  private parsePrivMsg(line: string): ChatMessage | null {
    let displayName = '';
    let rest = line;
    if (line.startsWith('@')) {
      const spaceIdx = line.indexOf(' ');
      if (spaceIdx === -1) return null;
      const tags = line.slice(1, spaceIdx).split(';');
      for (const t of tags) {
        if (t.startsWith('display-name=')) {
          displayName = t.slice('display-name='.length);
        }
      }
      rest = line.slice(spaceIdx + 1);
    }

    const match = rest.match(/^:([^!]+)![^ ]+ PRIVMSG #[^ ]+ :(.*)$/);
    if (!match) return null;
    const author = (displayName || match[1]).slice(0, 40);
    const text = match[2].trim().slice(0, 280);
    if (!text) return null;

    return {
      id: `tw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      platform: 'twitch',
      author,
      text,
      timestamp: Date.now(),
    };
  }
}
