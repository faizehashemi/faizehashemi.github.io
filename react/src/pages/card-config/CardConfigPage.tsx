import { useState } from 'react';
import { Download, ExternalLink, KeyRound, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSite } from '@/pms/PmsContext';
import { BRIDGE_FILENAME, BRIDGE_PY } from './bridge-src';

// Room Card Configuration (Rooms): issue the hotel's own door cards from PMS, on the existing locks, without the vendor's card-purchase lock-in.
// A browser cannot reach a USB card reader on its own, so a tiny "bridge" program runs once on the desk PC next to the reader; this page keeps that
// download handy and explains the steps. The card writing itself is being finished (see the status below); for now the bridge can read a card and
// clone a working one onto a blank, which is enough to prove a blank opens the room.

const BRIDGE_URL = 'http://127.0.0.1:8777/';

export default function CardConfigPage() {
    const { site } = useSite();
    const [done, setDone] = useState(false);

    const downloadBridge = () => {
        const blob = new Blob([BRIDGE_PY], { type: 'text/x-python' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = BRIDGE_FILENAME;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        setDone(true);
    };

    return (
        <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-10 pt-4 sm:px-4">
            <header>
                <h1 className="text-2xl font-bold text-primary">Room card configuration</h1>
                <p className="text-muted-foreground">{site.label}. Issue the hotel's own door cards on the existing locks — our cards, our branding, no vendor card-purchase lock-in.</p>
            </header>

            <Card><CardContent className="grid gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Download className="size-5" /> The desk bridge</h2>
                <p>A card is written by a reader plugged into the desk PC, and a web page cannot reach a USB reader on its own. So one small helper — the <b>bridge</b> — runs on the desk PC next to the reader. PMS talks to it; the desk only ever uses PMS.</p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={downloadBridge}><Download className="size-4" /> Download the bridge ({BRIDGE_FILENAME})</Button>
                    <Button variant="outline" asChild><a href={BRIDGE_URL} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open the bridge</a></Button>
                </div>
                {done && <p className="text-sm text-muted-foreground">Saved. Put it on the desk PC and follow the steps below.</p>}
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="text-lg font-bold">Set it up on the desk PC (once)</h2>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>Install <b>Python 3</b> from python.org (tick “Add Python to PATH”).</li>
                    <li>Open Command Prompt and run: <code className="rounded bg-muted px-1.5 py-0.5">pip install pyscard</code></li>
                    <li>Put <code className="rounded bg-muted px-1.5 py-0.5">{BRIDGE_FILENAME}</code> on the desk PC and double-click it (or run <code className="rounded bg-muted px-1.5 py-0.5">python {BRIDGE_FILENAME}</code>). Leave the window open.</li>
                    <li>Plug the card reader into that PC. Then use <b>Open the bridge</b> above, or come back to issue cards here.</li>
                </ol>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5" /> Prove a blank opens a room</h2>
                <p>Until the “issue new card” step is finished, you can already test the whole chain by cloning an existing card:</p>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>Issue a normal guest card for a room (e.g. 516) in the lock software as usual.</li>
                    <li>In the bridge, <b>Read card</b> with that card on the reader.</li>
                    <li>Put a blank card and <b>Clone to blank</b>.</li>
                    <li>Try the blank on that door. If it opens, the reader, bridge and card writing all work.</li>
                </ol>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Cpu className="size-5" /> Status</h2>
                <ul className="ml-5 list-disc space-y-1 text-sm">
                    <li><span className="font-semibold text-foreground">Confirmed:</span> the cards are Mifare Classic 1K; the lock data sits in sector 1; rooms are addressed building.floor.room.</li>
                    <li><span className="font-semibold text-foreground">Being finished:</span> issuing a brand-new card for any room and checkout straight from a slip — this needs the sector-1 key and byte layout, which we read from a working card (above) or lift from the installed program.</li>
                    <li>Issuing from PMS will appear here once that is ready; this page and the bridge do not change the current locks or cards.</li>
                </ul>
            </CardContent></Card>
        </div>
    );
}
