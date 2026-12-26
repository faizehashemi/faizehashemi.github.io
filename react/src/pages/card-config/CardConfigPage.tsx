import { Download, ExternalLink, KeyRound, Cpu, Network } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSite } from '@/pms/PmsContext';

// Room Card Configuration (Rooms): issue the hotel's own door cards from PMS on the EXISTING locks, without the vendor card-purchase lock-in.
// Approach: the Akada / HLS locks are a commodity OEM family whose lock software exposes a DOCUMENTED TCP/IP "PMS Server" interface. PMS sends a
// one-line command ("issue a card for room 516, check out on this date") and the software's encoder writes a blank card. No card key or byte layout
// is needed. A browser can't open a raw TCP socket, so a tiny connector (single .exe) sits between PMS and the PMS Server.

const CONNECTOR = '/tools/PMS-Card-Connector.exe';
const CONNECTOR_URL = 'http://127.0.0.1:8781/';

export default function CardConfigPage() {
    const { site } = useSite();
    return (
        <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-10 pt-4 sm:px-4">
            <header>
                <h1 className="text-2xl font-bold text-primary">Room card configuration</h1>
                <p className="text-muted-foreground">{site.label}. Issue the hotel's own door cards on the existing locks — our cards, our branding, no vendor card-purchase lock-in.</p>
            </header>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Network className="size-5" /> How it works</h2>
                <p>PMS does not re-invent the encoder. The Akada locks are a standard family whose software has a <b>documented interface</b> for exactly this. PMS sends it one line — “issue a card for room 516, checking out on this date” — and the software’s encoder writes a blank card. Nothing about the card’s secret key or layout is needed, and your own blank cards with your branding still work.</p>
                <p className="text-sm text-muted-foreground">A web page cannot open a direct network link to the lock software, so one small <b>connector</b> runs on a PC on the hotel network and passes the command across. The desk only ever uses PMS.</p>
            </CardContent></Card>

            <Card><CardContent className="grid gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Download className="size-5" /> The connector</h2>
                <p>One file, nothing to install. Run it on a Windows 10/11 PC on the hotel network (it can be the lock-software PC or any other).</p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild><a href={CONNECTOR} download><Download className="size-4" /> Download the connector (.exe)</a></Button>
                    <Button variant="outline" asChild><a href={CONNECTOR_URL} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open the connector</a></Button>
                </div>
                <p className="text-sm text-muted-foreground">Windows may show a “Windows protected your PC” warning for an unsigned file — click <b>More info → Run anyway</b>. Leave the window open while the desk issues cards.</p>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="text-lg font-bold">Switch it on</h2>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>On the lock-software PC, make sure the <b>PMS Server</b> (and the card-encoder <b>PMS Client</b>) is installed and running. Note its <b>host / IP and port</b> (default <code className="rounded bg-muted px-1.5 py-0.5">10003</code>).</li>
                    <li>Run the connector (above) and open it — <code className="rounded bg-muted px-1.5 py-0.5">{CONNECTOR_URL}</code>.</li>
                    <li>Enter the host and port and press <b>Save &amp; test</b>. The log should show a reply.</li>
                    <li>Put a <b>blank card on the encoder</b>, fill in room (e.g. 516), name and dates, and press <b>Issue card</b>. Try it on the door.</li>
                </ol>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Cpu className="size-5" /> Status</h2>
                <ul className="ml-5 list-disc space-y-1 text-sm">
                    <li><span className="font-semibold text-foreground">Approach:</span> a documented PMS interface to the existing lock software — no card key or layout to reverse-engineer, no per-card guesswork.</li>
                    <li><span className="font-semibold text-foreground">Built &amp; tested:</span> the connector speaks the exact documented command (issue card <code className="rounded bg-muted px-1.5 py-0.5">I</code>, read card <code className="rounded bg-muted px-1.5 py-0.5">E</code>) and decodes the reply, verified against a mock server.</li>
                    <li><span className="font-semibold text-foreground">Last step:</span> point it at the real PMS Server and issue a live card for 516, then “Issue card” gets wired onto the slip here.</li>
                    <li>This page and the connector do not change the current locks or cards.</li>
                </ul>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5" /> What I need to finish it</h2>
                <p className="text-sm">Confirm the <b>PMS Server</b> is running on the lock-software PC and send me its <b>host / IP and port</b> (and that the card-encoder <b>PMS Client</b> is set up). Then we issue a live 516 card and wire issuing straight from a slip into this page. If Akada can share their PMS SDK/spec, even better — the build stays identical.</p>
            </CardContent></Card>
        </div>
    );
}
