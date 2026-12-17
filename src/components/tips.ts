// Short strategy tips shown on the title screen, one at a time.
export interface Tip {
  icon: string;
  color: string;
  text: string;
}

export const TIPS: Tip[] = [
  { icon: '⚖', color: '#b48cf2', text: 'Podepisujte zakázky hlavně slabší straně. Silnější brzy dobude další uzel a s ním i hlavní město.' },
  { icon: '🌧', color: '#5aa9e6', text: 'Déšť ničí plátovou zbroj i řecký oheň. Před deštivou fází nabídněte raději pontony nebo píky.' },
  { icon: '⚡', color: '#f0a33c', text: 'Expresní poptávky z fronty platí +50 %, ale mají termín na zítřek. Vyplatí se, jen když už máte zboží skladem.' },
  { icon: '☠', color: '#e5584a', text: 'Sabotáž se prodá za plnou cenu, dokud ji inspektor neodhalí. Křehké šarže se rozpadnou až v bitvě, a to vás neprozradí hned.' },
  { icon: '🔍', color: '#f0a33c', text: 'Při 100 % podezření vás strana veřejně obviní. Padělatel účetních knih je levnější než ztracená důvěra.' },
  { icon: '👷', color: '#56c28a', text: 'Mistr zkracuje výrobu, ale sabotáž pro stranu, se kterou sympatizuje, mu bere loajalitu. Pod 15 uteče a prozradí vás.' },
  { icon: '📜', color: '#f2c14e', text: 'Válečné dluhopisy nesou kupon každý den. Prázdná pokladna frakce vám ale za dodávky zaplatí právě dluhopisy.' },
  { icon: '🕯', color: '#b48cf2', text: 'Zpravodajský střípek prodejte soupeři té strany, o které je. Kupec získá +15 % v příští fázi bitvy.' },
  { icon: '🛒', color: '#9fb4c8', text: 'Velké nákupy zvedají cenu suroviny. Nakupujte po menších dávkách, nebo když je surovina „levná“.' },
  { icon: '📖', color: '#d4a359', text: 'Zápisník (klávesa J) ukazuje, co je na stole, co běží a co se stalo. Můžete si do něj psát vlastní plán.' },
  { icon: '🕊', color: '#4cc38a', text: 'Architekt míru: vyčerpejte obě pokladny pod 300 zlatých, zatímco fronta stojí u Kamenného mostu.' },
  { icon: '🏭', color: '#c8a05a', text: 'Nečinná dílna je ztracený den. Na konci dne vás hra upozorní, pokud některá stojí.' },
];
