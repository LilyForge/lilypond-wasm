\version "2.26.0"
\score { \new PianoStaff <<
 \new Staff = "up" << { \voiceOne c''4 d'' e'' f'' } \\ { \voiceTwo g'2 a' } >>
 \new Staff = "down" { \clef bass c2 \change Staff = "up" e'2 }
>> \layout {} \midi {} }
