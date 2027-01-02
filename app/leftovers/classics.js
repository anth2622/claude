// Great moments in Knicks and Giants history. Each clip is on an official NBA or team YouTube channel that allows
// playing on other sites (the NFL's own channel doesn't). To add one, copy a line; `yt` is the video's id.
export const CLASSICS = {
  Knicks: { color: '#006bb6', alt: '#f58426', clips: [
    { yt: '_nl86PhybS0', year: 2026, title: 'Champions again', lead: "The Knicks waited 53 years, and then it happened! Watch them become the champions in 2026!", pal: "Fifty-three years! I complain when dinner is five minutes late. And I'm right to." },
    { yt: '8Fm9i0VHt18', year: 2026, title: "Brunson's 45 in the Finals", lead: "In the 2026 Finals, Jalen Brunson scored 45 points to finish off the Spurs!", pal: "Forty-five! And I bet somebody still told him to pick up his socks." },
    { yt: 'sOQKRjP3ZJk', year: 2026, title: "Anunoby's tip-in", lead: "Game 4 of the 2026 Finals! Watch OG Anunoby fly in for the tip!", pal: "I tipped something in once. It was the trash. Nobody made a highlight." },
    { yt: '58ol43f8-Us', year: 2025, title: 'Comeback in Boston', lead: "In the 2025 playoffs, the Knicks were 20 points behind in Boston. They did not give up!", pal: "Twenty points behind! I'd have gone home to beat the traffic. I don't even drive." },
    { yt: 'UbEnKGUCT1s', year: 2024, title: "Brunson's playoff 47", lead: "Jalen Brunson scored 47 points in one playoff game in 2024! Here's how he did it!", pal: "Forty-seven points. I got tired just hearing the number." },
    { yt: 'AmgBKuq7kQY', year: 2014, title: "Carmelo's 62", lead: "In 2014, Carmelo Anthony scored 62 points at Madison Square Garden! The crowd went wild!", pal: "It's called a garden. I went looking. No tomatoes! Not one!" },
    { yt: 'XtmbzPOOsR0', year: 2012, title: 'Linsanity', lead: "In 2012, Jeremy Lin came off the bench and everybody went crazy! They called it Linsanity! Watch him win it at the end!", pal: "He was on the bench? I get on the bench, and suddenly there's a rule about the bench." },
    { yt: 'sgI0YCVse9U', year: 'Legend', title: "Patrick Ewing's top 10", lead: "Patrick Ewing was seven feet tall, and nobody scored more points for the Knicks! Here are his best plays!", pal: "Seven feet! I have four feet, and I can barely keep track of those." },
    { yt: 'xhKr_hKmdzU', year: 1970, title: "Frazier's Game 7", lead: "1970! Game 7 of the Finals! Walt Frazier had 36 points and 19 assists, and the Knicks won it all!", pal: "They called him Clyde. That's a dog's name. I'm not upset. I'm just saying we had it first." },
    { yt: 'SeITaf3e2Uo', year: 1970, title: 'Willis Reed walks out', lead: "Willis Reed had a hurt leg, but he walked out to play Game 7 anyway! His team was so happy to see him!", pal: "I hurt my paw once. I got carried to the couch for a week. It was the other paw by Tuesday." },
  ] },
  Giants: { color: '#0b2265', alt: '#a71930', clips: [
    { yt: '-XdD6rRRo4Q', year: 2008, title: 'The helmet catch', lead: "The Patriots had not lost all year! Then David Tyree caught a ball against his helmet, and the Giants won the Super Bowl!", pal: "He caught it with his hat! I catch things with my face, and they call it begging." },
    { yt: 'q5wV3xuxHtE', year: 2012, title: 'Super Bowl 46', lead: "Four years later, the Giants played the Patriots in the Super Bowl again. And they beat them again!", pal: "The same two teams! You'd think one of them would try a different restaurant." },
    { yt: 'O5aLZAJ-NjY', year: 'Legend', title: "Eli Manning's top 10", lead: "Eli Manning won two Super Bowls with the Giants! Here are his ten best plays!", pal: "He throws it, and somebody else runs to get it. Finally, a man who understands fetch." },
    { yt: 'OJTqNFM2VHY', year: 1987, title: 'The first Super Bowl win', lead: "The Giants won their first Super Bowl in 1987! Phil Simms threw 25 passes, and 22 were caught!", pal: "Only three on the ground? I drop more than that eating one biscuit." },
    { yt: '48WlqAzXeU0', year: 1982, title: "Lawrence Taylor's Thanksgiving", lead: "Thanksgiving, 1982! Lawrence Taylor grabbed the ball and ran it back 97 yards for a touchdown!", pal: "He grabbed it and ran, on Thanksgiving, and they cheered. I did that with a turkey. Very different reaction." },
    { yt: 'gmIMYUEZxCw', year: 'Legend', title: 'Greatest playoff moments', lead: "Let's see the biggest playoff moments in Giants history, all in a row!", pal: "They're called the Giants, and they're regular people! Tall, sure. But I expected a beanstalk." },
  ] },
};

/** One classic as a segment of the show: the story, the clip, then a joke. */
export const classicSegment = (team, c) => {
  const classic = { ...c, team, color: CLASSICS[team].color, alt: CLASSICS[team].alt };
  return { id: `classic:${c.yt}`, title: c.title, beats: [
    { who: 'lead', text: c.lead, classic, pop: true }, { who: 'lead', text: '', tape: true, classic }, { who: 'pal', text: c.pal, classic },
  ] };
};
export const classicLines = () => Object.values(CLASSICS).flatMap(t => t.clips.flatMap(c => [{ who: 'lead', text: c.lead }, { who: 'pal', text: c.pal }]));
