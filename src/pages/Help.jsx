import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { Card, CardHead, ICON, PageHeader, SearchInput } from '../components/ui.jsx';

const FAQ = [
  ['How do I take a new order?', 'Press New order. Search the customer by name or phone, or add a new one. Pick what they are ordering (wedding card, shield, mug…); the form then asks for that product\'s details. Add the advance if they paid one, then Save order.'],
  ['Where do I put the wedding card design number?', 'On a wedding card item, choose the design from "Card design number". The list comes from Inventory, where each design in the sample book has its own code like WC-1001. Its sale price fills in automatically.'],
  ['When is stock taken out?', 'When an order moves to Printing, the cards or blanks it uses are taken out of stock. If the order is cancelled after that, they go back into stock. If there isn\'t enough, the app says so and the order stays where it is.'],
  ['How do I record a payment?', 'Open the order and use Receive payment. The balance updates straight away and the payment appears under Payments.'],
  ['How do I add stock I bought?', 'Open Inventory, click the item, choose Add (purchase), enter the quantity and cost, and save. Also add the money spent under Expenses so the reports show it.'],
  ['What do the order steps mean?', 'Received (order taken) → Designing → Proof sent (shown to the customer) → Approved → Printing → Ready (waiting for pickup) → Delivered. An order can be cancelled before delivery.'],
  ['Who can see what?', 'Staff can take orders, receive payments and change stock. Managers can also add expenses and see reports. The owner can do everything, including adding staff in Settings.'],
  ['I forgot my password', 'Ask the owner. In Settings → Staff they can switch your account off and on, and add a new account for you if needed.'],
  ['How do I link design files to an order?', 'In New order, or in an open order under Files, press Browse files and pick the PDF, CorelDRAW, Illustrator or Photoshop files. Or Shift + right-click a file in Windows, choose "Copy as path" and paste it in the box. Only the path is saved; the file stays on the computer. Click a linked file to open it in its own program, or use the folder button to show it in its folder.'],
  ['Linked files do not open', 'Each computer needs the MS Printers file helper, set up once. Click a linked file or Browse files and the portal shows the setup: copy the command, open PowerShell, paste it and press Enter. After that it starts by itself with Windows. A file on another computer opens only if that folder is shared on the network and the path starts with \\\\COMPUTER-NAME.'],
  ['I left a form halfway. Is it lost?', 'No. A new order, an order being edited, a new customer or an expense you leave halfway is kept as a draft on this computer, shown as a round bubble at the bottom right. Hover it to see what it is, click it and the form opens again exactly where you left it. It goes away once you save, or press Cancel, or the × on the bubble.'],
  ['How do I give the customer a bill?', 'Open the order and press Bill. A PDF bill opens with the logo, bill number, date, every item with quantity, rate and amount, the net amount, what has been received and the balance. Press Print to print it, or Download PDF to save it or send it on WhatsApp.'],
  ['Can I change an order after saving it?', 'Yes. Open the order and press Edit. You can change the customer, due date, priority, discount and notes at any time, and the items and prices until printing starts. The total can\'t go below what the customer has already paid.'],
  ['How do I see who did what?', 'The owner can open Activity in the sidebar. Every change is listed with who made it and when: orders taken and moved, payments, customers, stock, expenses, rates and staff accounts, plus sign-ins and failed sign-in attempts. Filter by person, by kind of work or by period, search an order number or name, and Export it to Excel.'],
  ['How do I see profit?', 'Open Reports and pick a period. Profit is the money collected minus expenses in that period. "Still to collect" shows what customers still owe on open orders.'],
];

const LINKS = [
  ['/orders/new', 'New order', 'Take an order at the counter'],
  ['/orders', 'Orders', 'Find an order, move it forward, take payment'],
  ['/inventory', 'Inventory', 'Check and add stock'],
  ['/reports', 'Reports', 'Sales, expenses and profit'],
];

export default function Help() {
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? FAQ.filter(([a, b]) => `${a} ${b}`.toLowerCase().includes(term)) : FAQ;
  }, [q]);

  return (
    <>
      <PageHeader title="Help" meta="How to do the everyday work in MS Printers" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card flush className="xl:col-span-2">
          <div className="p-6 pb-4"><SearchInput value={q} onChange={setQ} placeholder="Search questions" /></div>
          {items.length === 0 ? (
            <p className="border-t border-line px-6 py-12 text-center text-sm text-fg-2">No questions match “{q}”</p>
          ) : (
            <ul className="border-t border-line">
              {items.map(([question, answer]) => (
                <li key={question} className="border-b border-line last:border-0">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-sm font-medium transition-colors duration-150 hover:bg-raised/60 [&::-webkit-details-marker]:hidden">
                      {question}
                      <ChevronDown {...ICON} className="size-4 shrink-0 text-fg-3 transition-transform duration-150 group-open:rotate-180" />
                    </summary>
                    <p className="max-w-2xl px-6 pb-4 text-sm text-fg-2">{answer}</p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHead title="Go to" />
          <ul className="mt-4 space-y-1">
            {LINKS.map(([to, label, desc]) => (
              <li key={to}>
                <Link to={to} className="-mx-2 block rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-raised">
                  <span className="text-sm font-medium">{label}</span>
                  <span className="block text-sm text-fg-2">{desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
