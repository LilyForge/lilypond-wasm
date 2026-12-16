\version "2.26.0"
\paper { page-breaking = #ly:page-turn-breaking }
music = \relative c' { \repeat unfold 24 { c16 d e f g a b c d c b a g f e d | } }
\score { \new StaffGroup <<
 \new Staff \with { instrumentName = "Flutes" } { \transpose c c' \music }
 \new Staff \with { instrumentName = "Oboes" } { \music }
 \new Staff \with { instrumentName = "Clarinets" } { \transpose c g \music }
 \new Staff \with { instrumentName = "Bassoons" } { \clef bass \transpose c c, \music }
 \new Staff \with { instrumentName = "Horns" } { \music }
 \new Staff \with { instrumentName = "Trumpets" } { \transpose c g \music }
 \new Staff \with { instrumentName = "Violins I" } { \music }
 \new Staff \with { instrumentName = "Violins II" } { \music }
 \new Staff \with { instrumentName = "Violas" } { \clef alto \music }
 \new Staff \with { instrumentName = "Cellos" } { \clef bass \transpose c c, \music }
>> \layout {} \midi {} }
