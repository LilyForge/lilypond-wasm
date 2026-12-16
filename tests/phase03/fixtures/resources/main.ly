\version "2.26.0"
#(load (ly:find-file "assets/helpers.scm" #t))
#(record-fallback)
#(ly:font-config-add-font (ly:find-file "assets/é space.ttf" #t))
#(let ((found (ly:font-config-get-font-file "LilyForge Fixture")))
   (if (not (string-endswith found "assets/é space.ttf"))
       (ly:error "custom font selection failed"))
   (ly:message (string-append "PHASE03_FONT=" found)))
#(set-default-paper-size "a6")
\header { tagline = ##f }
\book {
  \bookOutputSuffix "parts"
  \bookpart {
    \markup \override #'(fonts . ((serif . "LilyForge Fixture"))) "A"
    \markup \image #X #12 "assets/é image.png"
    \score { { c'1 } }
    \pageBreak
    \score { { d'1 } }
  }
  \bookpart {
    \score { { e'1 } }
  }
}
