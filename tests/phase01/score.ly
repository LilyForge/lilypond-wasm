\version "2.26.0"
\include "nested/music.ily"
#(define (twice x) (* 2 x))
\header { title = "Phase 01" }
\score {
  \new Staff { \relative c' { c4^\markup { #(number->string (twice 2)) } \phaseNotes } }
  \layout { }
  \midi { \tempo 4 = 90 }
}
