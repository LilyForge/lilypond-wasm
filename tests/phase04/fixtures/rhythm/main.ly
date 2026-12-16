\version "2.26.0"
\score { \new Staff <<
 \new Voice { \voiceOne \time 4/4 \tempo 4 = 60 \tuplet 3/2 { c''4 \tuplet 3/2 { d''8 e'' f'' } g''4 } a''2 | \time 3/4 \tempo 4 = 96 b''2. }
 \new Voice { \voiceTwo \tuplet 5/4 { c'8 d' e' f' g' } a'2 | g'2. }
>> \layout {} \midi {} }
