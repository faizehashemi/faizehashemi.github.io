import { Download, ExternalLink, KeyRound, Cpu, Network } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSite } from '@/pms/PmsContext';

// Room Card Configuration (Rooms): issue the hotel's own door cards from PMS on the EXISTING locks, without the vendor card-purchase lock-in.
// Approach (chosen 2026-12-26): drive the HLS lock software over its built-in FIAS interface — PMS tells HLS to encode a card and HLS does it on its
// own reader, so no card key or byte layout is needed. A browser can't open a raw TCP socket, so a tiny connector (single .exe) sits between PMS and
// the HLS FIAS gateway. This page keeps that connector download handy and explains how to switch it on.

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
                <p>PMS does not re-invent the encoder. It drives the existing <b>HLS</b> lock software over its built-in <b>FIAS</b> interface: PMS says “encode a card for room 516 until this date”, and HLS writes the card on its own reader. Nothing about the card’s secret key or layout is needed, and your own blank cards with your branding still work.</p>
                <p className="text-sm text-muted-foreground">A web page cannot open a direct network link to HLS, so one small <b>connector</b> runs on a PC on the hotel network and passes messages between PMS and HLS. The desk only ever uses PMS.</p>
            </CardContent></Card>

            <Card><CardContent className="grid gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Download className="size-5" /> The connector</h2>
                <p>One file, nothing to install. Run it on a Windows 10/11 PC on the hotel network (it can be the HLS PC or any other).</p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild><a href={CONNECTOR} download><Download className="size-4" /> Download the connector (.exe)</a></Button>
                    <Button variant="outline" asChild><a href={CONNECTOR_URL} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open the connector</a></Button>
                </div>
                <p className="text-sm text-muted-foreground">Windows may show a “Windows protected your PC” warning for an unsigned file — click <b>More info → Run anyway</b>. Leave the window open while the desk issues cards.</p>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="text-lg font-bold">Switch it on</h2>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>On the HLS PC, turn on the <b>FIAS gateway</b> (“FIAS for STK”) and note its <b>IP address, port and password</b>.</li>
                    <li>Run the connector (above) and open it — <code className="rounded bg-muted px-1.5 py-0.5">{CONNECTOR_URL}</code>.</li>
                    <li>Enter the gateway’s IP, port and password, then <b>Connect</b>. The live log should show the link come up.</li>
                    <li>Issue a test card for a room (e.g. 516) and try it on the door.</li>
                </ol>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Cpu className="size-5" /> Status</h2>
                <ul className="ml-5 list-disc space-y-1 text-sm">
                    <li><span className="font-semibold text-foreground">Chosen approach:</span> drive HLS over FIAS — no card key or layout to reverse-engineer.</li>
                    <li><span className="font-semibold text-foreground">Confirmed:</span> HLS has the FIAS interface built in (it was never connected); building MOHAMMADI, rooms addressed building.floor.room.</li>
                    <li><span className="font-semibold text-foreground">Last step:</span> with the gateway switched on, the exact “encode card” message is tuned against it live (the connector shows every line), then “Issue card” appears on the slip here.</li>
                    <li>This page and the connector do not change the current locks or cards.</li>
                </ul>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5" /> What I need to finish it</h2>
                <p className="text-sm">Turn on the FIAS gateway on the HLS PC and send me its <b>IP address, port and password</b>. Then the connector’s message to HLS is calibrated, and issuing cards straight from a slip is wired into this page.</p>
            </CardContent></Card>
        </div>
    );
}
