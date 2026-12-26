import { Download, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSite } from '@/pms/PmsContext';

const CONNECTOR = '/tools/PMS-Card-Connector.exe';
const CONNECTOR_URL = 'http://127.0.0.1:8781/';

export default function CardConfigPage() {
    const { site } = useSite();
    return (
        <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-10 pt-4 sm:px-4">
            <header>
                <h1 className="text-2xl font-bold text-primary">Room card configuration</h1>
                <p className="text-muted-foreground">{site.label}. Issue room door cards from the desk.</p>
            </header>

            <Card><CardContent className="grid gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold"><Download className="size-5" /> Desk connector</h2>
                <p>Run this once on the desk PC. It lets the desk issue cards on the room encoder.</p>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild><a href={CONNECTOR} download><Download className="size-4" /> Download connector</a></Button>
                    <Button variant="outline" asChild><a href={CONNECTOR_URL} target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Open connector</a></Button>
                </div>
                <p className="text-sm text-muted-foreground">If Windows shows a protection notice, choose <b>More info → Run anyway</b>. Keep the window open while issuing cards.</p>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="text-lg font-bold">Set up (once)</h2>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>Run the connector, then press <b>Open connector</b>.</li>
                    <li>Enter the encoder PC’s <b>host / IP and port</b> and press <b>Save &amp; test</b>.</li>
                </ol>
            </CardContent></Card>

            <Card><CardContent className="grid gap-2">
                <h2 className="text-lg font-bold">Issue a card</h2>
                <ol className="ml-5 list-decimal space-y-1">
                    <li>Place a blank card on the encoder.</li>
                    <li>Enter the room, guest name, and check-in / check-out dates.</li>
                    <li>Press <b>Issue card</b>.</li>
                </ol>
            </CardContent></Card>
        </div>
    );
}
