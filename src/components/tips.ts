// Short strategy tips shown on the title screen, one at a time.
import { L } from '../i18n';

export interface Tip {
  icon: string;
  color: string;
  text: string;
}

export const TIPS: Tip[] = [
  { icon: '⚖', color: '#c08cff', text: L('Podepisujte zakázky hlavně slabší straně. Silnější brzy dobude další uzel a s ním i hlavní město.', "Sign orders mainly with the weaker side. The stronger one will soon take another node, and with it the capital.") },
  { icon: '🌧', color: '#4fb3ff', text: L('Déšť ničí plátovou zbroj i řecký oheň. Před deštivou fází nabídněte raději pontony nebo píky.', "Rain ruins plate armour and Greek fire. Before a rainy phase offer pontoons or pikes instead.") },
  { icon: '⚡', color: '#ffae3d', text: L('Expresní poptávky z fronty platí +50 %, ale mají termín na zítřek. Vyplatí se, jen když už máte zboží skladem.', "Express requests from the front pay +50 %, but are due tomorrow. They only pay off if you already have the goods in stock.") },
  { icon: '☠', color: '#ff5f4f', text: L('Sabotáž se prodá za plnou cenu, dokud ji inspektor neodhalí. Křehké šarže se rozpadnou až v bitvě, a to vás neprozradí hned.', "Sabotage sells at full price until an inspector uncovers it. Brittle batches only fall apart in battle, and that won't give you away at once.") },
  { icon: '🔍', color: '#ffae3d', text: L('Při 100 % podezření vás strana veřejně obviní. Padělatel účetních knih je levnější než ztracená důvěra.', "At 100 % suspicion a side accuses you publicly. The ledger forger is cheaper than lost trust.") },
  { icon: '👷', color: '#46d690', text: L('Mistr zkracuje výrobu, ale sabotáž pro stranu, se kterou sympatizuje, mu bere loajalitu. Pod 15 uteče a prozradí vás.', "A master shortens production, but sabotage against the side they sympathise with costs loyalty. Below 15 they flee and give you away.") },
  { icon: '📜', color: '#ffcc4d', text: L('Válečné dluhopisy nesou kupon každý den. Prázdná pokladna frakce vám ale za dodávky zaplatí právě dluhopisy.', "War bonds pay a coupon every day. But a faction with an empty treasury pays for deliveries in bonds.") },
  { icon: '🕯', color: '#c08cff', text: L('Zpravodajský střípek prodejte soupeři té strany, o které je. Kupec získá +15 % v příští fázi bitvy.', "Sell an intelligence fragment to the rival of the side it's about. The buyer gains +15 % in the next battle phase.") },
  { icon: '🛒', color: '#9fb4c8', text: L('Velké nákupy zvedají cenu suroviny. Nakupujte po menších dávkách, nebo když je surovina „levná“.', "Large purchases raise a material's price. Buy in smaller lots, or when the material is \"cheap\".") },
  { icon: '📖', color: '#e8b04a', text: L('Zápisník (klávesa J) ukazuje, co je na stole, co běží a co se stalo. Můžete si do něj psát vlastní plán.', "The Journal (key J) shows what's on the table, what's running and what happened. You can write your own plan in it.") },
  { icon: '🕊', color: '#3fd68f', text: L('Architekt míru: vyčerpejte obě pokladny pod 300 zlatých, zatímco fronta stojí u Kamenného mostu.', "Architect of peace: drain both treasuries below 300 gold while the front stands at the Stone Bridge.") },
  { icon: '🏭', color: '#c8a05a', text: L('Nečinná dílna je ztracený den. Na konci dne vás hra upozorní, pokud některá stojí.', "An idle workshop is a lost day. At the end of the day the game warns you if one is idle.") },
];
