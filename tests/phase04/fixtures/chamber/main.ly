\version "2.26.0"
\score { \new StaffGroup <<
 \new Staff \with { instrumentName = "Flute" } { \time 5/8 \tuplet 3/2 { c''8 d'' e'' } f''8 g'' a'' }
 \new Staff \with { instrumentName = "Clarinet" } { \time 5/8 c'4 d'4 e'8 }
 \new Staff \with { instrumentName = "Cello" } { \clef bass \time 5/8 c4 g,4 c8 }
>> \layout {} \midi {} }
