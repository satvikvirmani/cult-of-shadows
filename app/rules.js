export function RulesSummary() {
  return (
    <div className="rules">
      <p><b>Teams.</b> Most players belong to the <span className="c-council">Council</span>. A few belong to the <span className="c-cult">Shadow Cult</span>, and one of them is the secret <b>Cult Leader</b>. Cult members know each other and know who the Leader is. The Leader does not know who the Cult members are.</p>
      <p><b>Each round.</b> The Presidential Candidate nominates a Chancellor on the board, and everyone votes Yes or No on their phone. A strict majority of Yes votes forms the government. The President draws 3 policies, discards 1 in secret and passes 2 to the Chancellor, who enacts 1.</p>
      <p><b>Term limits.</b> The last elected Chancellor can't be nominated. The last elected President can't be nominated either, unless only 5 players are alive.</p>
      <p><b>Failed elections.</b> Three failed governments in a row enact the top policy of the deck. Its power is ignored and term limits reset.</p>
      <p><b>Powers.</b> Some Cult policies give the President a power: Policy Peek, Investigate Loyalty, Special Election or Execution. Once 5 Cult policies are enacted, the government may veto an agenda if both the President and the Chancellor agree.</p>
      <p><b>Winning.</b> The Council wins with 5 Council policies or by executing the Cult Leader. The Cult wins with 6 Cult policies, or by electing the Cult Leader as Chancellor once 3 Cult policies are enacted.</p>
      <p><b>The deck</b> holds 6 Council and 11 Cult policies. It is reshuffled with the discards when fewer than 3 cards remain.</p>
    </div>
  );
}
