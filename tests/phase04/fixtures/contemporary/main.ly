\version "2.26.0"
\score { \relative c'' { cih4 \glissando deseh4 \pitchedTrill e4 \startTrillSpan g f4 \stopTrillSpan | \once \override NoteHead.stencil = #ly:text-interface::print \once \override NoteHead.text = \markup \draw-circle #0.7 #0.15 ##f g4 a4^\markup \italic "sul pont." b2 } \layout {} \midi {} }
