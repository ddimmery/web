---
title: "Build your own Pangram"
description: "Who checks the AI checkers? What's the alternative to AI detection?"
date: "2026-12-16"
categories:
  - ai
  - metascience
  - open-source
image: ./main-image.png
# math: true
---

*Kevin Munger and I are hosting a workshop on "[Methods of Metascience for a Machine Age](https://polmeth-workshop.ddimmery.com/)," attached to the EuroPolmeth Conference at the Hertie School in Berlin in late May. Submissions open until February 14.*

We're all getting caught in a deluge of AI generated writing. 
From our students, from our colleagues, and from random strangers on the internet.
It's a problem.
[I will not come to your house and kill you over this](https://samkriss.substack.com/p/if-you-let-ai-do-your-writing-i-will), but I will generally be frustrated.
The reason I'm frustrated is not really because I'm so precious about our writing being hand-crafted, but rather that I want to know there's human thought behind the thing that I'm reading.
Verifying this is hard or impossible.

I'm going to talk about two extremes: a system based only on reputation and a system based on technical verification.
I don't think either is a perfect solution, but the best we can do for now is a combination of the two based around open-source AI detection tools.
I've tried to make a small contribution to this.

## What we owe to each other

We’re responsible for the work that bears our name. I care substantially less about the means through which this work was generated. I believe in judging people by the quality of what they create, rather than the process through which it was generated. But creating work generates a responsibility from the author: you are shepherding this work into existence and therefore ought to stand behind its importance and translation into language that can be understood by your peers. This is the very basis of how academia ought to work.

There's no way to avoid this. A seminal work in computer security is Ken Thompson's ["Reflections on Trusting Trust"](https://www.cs.cmu.edu/~rdriley/487/papers/Thompson_1984_ReflectionsonTrustingTrust.pdf), which argues that you fundamentally cannot trust software that you did not fully write yourself: even if you fail to write just the compiler/interpreter of your code, a malicious compiler could make your software do whatever it wants. You can't verify your way out of this unless you write or inspect everything that you use (impossible unless you are [Terry Davis using TempleOS](https://en.wikipedia.org/wiki/TempleOS)). The only solution is that you must trust the _people_ who create the code you use.[^0]

In academia, we must commit to such systems of trust: the point cannot solely be about technical contributions, but about how work is placed within a larger body of human understanding. The journal Physical Review Letters wrote what I found to be [a thoughtful note on this point](https://journals.aps.org/prl/abstract/10.1103/d8tq-vyd7): "the PRL criteria remain the same, but in the context of generative AI we stress what a Letter should do: _we want to publish work that will significantly alter the course of research, leaving a lasting effect on future work_." In short, they are recommitting to the idea that scholarly research is not simply a checklist about correctness and importance, but a _relational_ task about how the work you do relates to other work and other researchers.

[^0]: I think my real controversial take is that to make trust networks legible, we should kill blinding in peer review. When we get that awful AI generated referee report, we should know who wrote it. And when we review AI slop, we should know their name.

Reputational systems work reasonably well for established researchers.
By now, I know the authors who I think put out consistently high quality work that I always want to read, and I know the authors who... do not.
The biggest difficulty we face is in supporting the early career researchers who do not yet have reputations to stand behind.
It would be very easy to lock ourselves away and only engage with those who have established reputations, but we must also seek ways to allow these junior scholars to get our attention.
Retreating to the networks we already have will hurt much of the progress we've made around opening up the discipline and letting new voices in.
We don't trust these scholars _yet_, but we need to preserve their ability to get our attention.

What do we owe to each other? 
I think we owe it to each other to share content (whether this is writing or software or anything else) that we want to be read, understood and appreciated by a human.
When we demand this from others, we should be transparent about exactly what we're asking for, and keep this principle in mind.

## The Pangram Police

In contrast, there is a growing chorus to build AI detection (usually Pangram is considered) into our systems.
Worse, there is a growing desire to snipe from the sidelines on whether things are AI generated before we have actually developed professional standards on what is appropriate or not.

I have a long list of complaints about Pangram which I won't be exhaustive about here.
Instead, I will make just three points, which I think demonstrate why we should not hope for Pangram to solve our woes.

First, all words are, for now, [human generated](https://freddiedeboer.substack.com/p/how-to-produce-a-pangram-4-false)[^1].
I think this immediately raises some alarm bells about what the construct that Pangram is measuring is.
There's a soup of how words are configured together that is a signal of what AI writing is.
Where do these signals come from?
[Largely from post-training](https://www.pangram.com/blog/no-llms-dont-just-mimic-human-text).
That is, when we try to stick in all the preferences we have about the way that AI should behave, we end up sticking in these writing tics as well.
In some sense, the reason AI writes like this is that we _like_ AI to write like this.
The muddle of what Pangram does is even more substantial when you get into their "AI-ASSISTED" label.
[Their own definition of this term](https://pangram-public.s3.us-east-1.amazonaws.com/pdf/pangram_4_technical_report.pdf) admits "this label is nebulous for a single token".
I really do think the only totally justifiable system of AI detection is the Sam Kriss system of "Reading this, I can tell your writing sucks", but we cannot use this to supplement a reputational system!
Our attention is exactly the thing we're trying to preserve; if we have to read something in order to know, we've already lost the battle.

[^1]: Or are, at least, the result of a complex social process culminating in the language we use.

Second, I don't see any reason that Pangram will keep working as well as it does forever.
Most of the numbers Pangram posts about their false positive rates are based on taking pre-AI data and running it through their models and seeing the rate they're flagged at.
Unfortunately, language changes a lot over time, so we're surely now out-of-distribution.
Will they achieve the same error-rates now? Five years from now?
I'm skeptical, but we'll see how [new evaluations](https://www.pangram.com/blog/a-call-for-new-pangram-evaluations) pan out.
I think this is a really hard problem, but nevertheless, I looked up results on positive-unlabelled learning (i.e. when we are uncertain about whether many texts are AI or human written, but have a substantial corpus of known AI-generated texts) and [the rates aren't necessarily worse than standard classification](https://arxiv.org/abs/1603.03130)!
So maybe there is ultimately some hope for models to keep working.
This brings me to the most important point.

Third, Pangram is proprietary.
There is no reason whatsoever that once they capture our institutions and we embed Pangram detection into our reviewing and our grading that they should continue to be honest and forthright with us about what their models do and how they work.
In academia, we have a long history of being captured by institutions like this: Elsevier and other publishers locking away the work we do behind expensive subscriptions or requiring absurd publication fees.
TurnItIn and other such plagiarism detection tools locking our universities into long-term contracts with uncheckable and unverifiable tools.
Sure, Pangram is investing in evaluation _now_ when they're trying to lock us in.
Will they continue to be so open in the future when their performance is most uncertain?
I'm not willing to bet my institutions on it.
One of the cool things about academia is that we're part of a broad institution that has lasted for hundreds of years: we should be forward looking!

Why should we put up with any of this? We don't _need_ Pangram standing behind these decisions because academic institutions stand on _our_ credibility, not the other way around.

## Open Source AI Detection

We have the power to build our own open tools for this and we must.
Ben Recht has written [the definitive post](https://www.argmin.net/p/the-five-boxing-wizards-jump-quickly) on this, actually building [a surprisingly effective tool, Wizard Boxer](https://github.com/benjamin-recht/wizard-boxer) for AI detection.
The machine learning is not difficult!
At similarly low levels of false positives, Wizard Boxer gets [reasonably good recall](https://github.com/benjamin-recht/wizard-boxer#readme), with under $40 spent on generating training data!

The reason why this is good is that it allows us to build systems that respect those who interact with them.
We can post a clear message about what we expect from submissions (e.g. strictly less than 100% AI) and allow submitters to check that themselves without requiring a proprietary intermediary[^3].
The alternative to this is to use systems of screening that will likely mean relying on reputational measures which are inaccessible to new scholars.
The existence of a transparent screener maintains accessibility to those who need it.
And if someone thinks the model is bad in some way, they can inspect it and they can modify it.
Recht has [already accepted a PR](https://github.com/benjamin-recht/wizard-boxer/pull/3) fixing a bug in the model: submit your changes, too, and help make it work better.
Maybe you'd prefer something trained on social science data?
Paul Goldsmith-Pinkham [built a detector based on a corpus of 45,000 economics papers](https://paulgp.substack.com/p/how-do-we-know-if-writing-is-ai#%C2%A7we-can-even-make-our-own-detector).

Most importantly, this isn't the 1990s, open source doesn't have to have an inconceivably worse learning curve.
You can test text in your browser using a tool I built, [Loupette](https://loupette.org/run#model=ddimmery/wizard-boxer-v3) (also [open-source](https://github.com/ddimmery/loupette)).
This tool downloads the model to your browser and runs it locally on your machine: the text is never sent to an intermediary and end-users don't have to mess around on the command line to get a working (local!) model[^2].
I've also hacked in a report image that you can share which uniquely identifies the settings (e.g. which model), the text and the score for you to share.
More importantly, perhaps, this tool doesn't depend on you deciding to use Wizard Boxer.
The vision is that it should work as much like [GitHub HTML Preview](https://htmlpreview.github.io/) as possible: just a light wrapper around where the development is already happening.
[Here](https://loupette.org/run#model=ddimmery/econ-ai-detector-v3)'s Loupette running Paul Goldsmith-Pinkham's detector of AI in economics working papers.

You don't need my permission to run a different model! 
[Just host an ONNX export of a model somewhere and write a config file to describe how to access it.](https://loupette.org/new)
This is kind of annoying to do, but luckily, [your agent can do this for you](https://github.com/ddimmery/loupette/blob/main/docs/loupette-json.md) without much work at all.
So fork Wizard Boxer, improve the model for _your_ use-case and let other people use it through Loupette.
Wizard Boxer has the same problems around constructs and generalization as Pangram, but unlike Pangram, we have the power to change it and evaluate it at will, which I think is a massive difference.
Build this (transparently!) into your workflow, not Pangram, and don't solely retreat into the ol' boys networks that reputational systems will replicate otherwise.

[^2]: I know nobody does this anymore; you can just ask your agent to do it for you.
[^3]: The hater would say that this allows for adversaries to cheat the system. Sure does! But the main thing it will do is allow students/submitters the ability to easily check their scores in advance. This will lead to their editing and rewriting to get the score down: i.e. proof of work, which is the very least we can ask for. If cheating ends up being too large of a problem, this can also be dealt with depending on the context (e.g. submission limits for journals/conferences).
