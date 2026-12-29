# Final V2 question bank: comparison with the original bank

The final bank changes **wording only**. Question IDs, order, types, answer values, scales, scoring links and statuses are the same, and the engine behaves the same with both banks. The project owner has approved this bank ([see below](#approval-by-the-project-owner)). All 220 questions still have the status `draft`, because no expert has reviewed them, and none is released to students.

| | Original bank | Final bank |
|---|---|---|
| Source | `src/v2/content/sampleQuestionBank.ts` and `bankExpansion.ts` | `DevTrack_Question_Bank_Handover/Source_Files/V2/v2-sample-bank-0.1.json` |
| In this project | unchanged | `src/server/assessment/bank/v2-final-2026-12-24.json`, an exact copy |
| Questions | 220 | 220, all IDs unique |
| Question bank hash | `4445d1fb…f2d00e` | `7561013c…464531` |
| Release fingerprint (demonstration) | `687a1bbd…484fa5` | `89066402…081edeb` |

The handover's TypeScript files and its JSON file hold identical questions. Its Excel file contains the same wording.

## Approval by the project owner

The project owner approved the final question bank, as it is, on 28 December 2026. The approval counts for exactly this bank:

- Version: `v2-final-2026-12-24`
- Question bank hash: `7561013c10543bfbc3bd9f7c2cee8c3bc67746bdd3506fea1ae9b04877464531`

Any later change to the bank gives another hash and needs a new approval.

**This approval is recorded here only.** The release process in `src/v2/review` was not changed, for these reasons:

- **Status of the questions.** `reviewed` and `active` need a written review of each question by somebody other than its author. The bank is refused without it.
- **Release authorisation.** This is the owner's own record in the process. It must name three earlier approvals, and none of them exists yet.
- **Released bank** (`RELEASED_BANK_HASH`). This names the bank that students get. It is set when the bank is released, not when it is approved.

Before the engine opens for students, it needs all of these:

| Needed | Given by |
|---|---|
| The rule for expert reviews: which roles, how many reviewers, which status they give | project owner |
| Reviews of the questions under this rule, by registered reviewers | reviewers |
| Method sign-off | measurement specialist |
| Ethics approval | ethics committee or institution |
| Evaluation of a pilot that ran under the ethics approval | measurement specialist |
| Release authorisation that names the three approvals above, and the released bank | project owner |
| Approved consent text | responsible ethics body |

The status values, the roles and the order are fixed in the code of the engine (`releaseGate.ts`, `releaseGovernance.ts`, `releaseDecisions.ts`, `consent.ts`). An owner who wants a shorter process has to decide that separately, because it changes the engine.

## What changed

| Compared | Result | Kind of change |
|---|---|---|
| Questions added or removed | 0 | none |
| Question IDs or order | 0 changed | none |
| Question text | 191 questions | wording |
| Option text | 75 options in 34 questions | wording |
| Scenario text | 13 questions | wording |
| Version number | 210 questions | record of the wording changes |
| Option IDs, order or number | 0 changed | none |
| Answer scales | 0 changed | none |
| Scoring links (target and direction) | 0 changed | none |
| Answer keys | neither bank has any | none |
| Rubric notes, evidence types, status | 0 changed | none |

In total, the wording of 209 questions differs. `thk_technical_curiosity_3` has a new version number but its original wording, because an earlier rewording was taken back.

## Question types

| Type | Questions | Shown by the engine |
|---|---|---|
| Rating, five points | 171 | yes |
| Experience, one of four answers | 15 | yes |
| Single choice | 14 | no |
| Scenario | 16 | no |
| Choose several | 4 | no |
| Written answer | 0 | the engine has no such type |

The adaptive engine never shows the 34 single choice, scenario and choose-several questions. This was already true for the original bank.

### Why 34 questions are never shown

They were left out on purpose, and the engine has no code to ask or score them. They are V2 questions, meant for description only.

- **Left out on purpose.** The header of `src/v2/adaptive/items.ts` names "the 34 scenario / single-select / multi-select drafts". It says they are kept as "unused" and never presented, because they have no place in a session: they are "descriptive or decision-dependent". The document it cites for this, `docs/V2_QUESTION_BANK_RECONCILIATION.md` §6, is not in this project, so the full reasoning could not be read.
- **Never meant to decide a career direction.** The questions' own notes say so: 31 are marked "Not career-fit evidence (U-07)". The other three are about willingness to learn and are marked "Reported separately; never career fit".
- **Not supported by the adaptive engine.** The bank format and its validator accept these types. The adaptive engine turns only ratings and experience questions into items it can ask, and the answer interface accepts only those two kinds.
- **Used by the older fixed-form survey of V2.** That survey asks a set list of questions. The handover's tests for it answer some of these questions and list the answers separately as "descriptive", without changing the career evidence. This project holds only its data formats (`src/v2/contract/formTypes.ts` and `sessionTypes.ts`), not its code (`src/v2/session/administration.ts`).
- **Not from the v1 banks.** None of the 34 IDs exists in v1.0.0, v1.1.0 or v1.2.0.

Leaving them out loses no topic: every area, thinking preference and work preference they mention also has rating questions. Showing them would need an engine change, and a decision on how their answers may be used.

| Group | Questions |
|---|---|
| Comparisons, single choice (14) | cmp_ai_vs_ml, cmp_cloud_vs_devops, cmp_web_vs_mobile, cmp_sysprog_vs_sysarch, cmp_qa_vs_devops, cmp_build_vs_design, cmp_design_vs_product, cmp_security_vs_testing, cmp_logic_vs_data, cmp_device_vs_computer, cmp_learning_vs_data, cmp_capacity_vs_protection, cmp_app_layer, cmp_ai_use_vs_decide |
| Scenarios (16) | scn_timetable_problem, scn_project_role, scn_learning_stuck, scn_slow_app, scn_group_disagree, scn_new_gadget, scn_poster_check, scn_launch_day, scn_visible_or_hidden, scn_open_or_clear, scn_team_role, scn_long_or_quick, scn_club_app_first, scn_robot_team, scn_learning_new_tool, scn_learning_feedback |
| Choose several (4) | pick_activities, pick_behind_scenes, pick_ai_and_data, pick_thinking_ways |

## Questions whose meaning may have shifted

The scoring data cannot show whether new wording still measures the same thing. An expert should compare these ten first. They were found by reading old and new side by side, not by a test. Apart from the two noted, they are not in the handover's list.

| Question | What to check |
|---|---|
| int_low_level_systems_1 | No longer mentions how a computer shares its time, only its memory. |
| int_system_design_2 | No longer mentions weighing trade-offs, and adds online ticket booking. The handover also asks to check the example. |
| int_ml_modeling_3 | "Learns fairly" became "a fair mix of examples". The handover also asks to check this. |
| int_quality_testing_2 | "Does what it promises" became "works", which is broader. |
| int_cloud_infrastructure_3 | Choosing where to store information became storing it. |
| thk_systematic_thinking_2 | No longer says that the routine is repeated the same way each time. |
| wrk_role_focus_high | "Spend much of my time helping" became "help", which is easier to agree with. |
| wrk_role_focus_high_2 | No longer mentions choosing between options. |
| wrk_work_rhythm_high | "Respond quickly to" urgent problems became "days full of" them. |
| wrk_work_rhythm_low_3 | No longer says "for a long time". |

## The 22 open question issues

All are still open. The text below is from the handover (`Model_Developer_Notes.md`).

| Question | Severity | Shown by the engine | Issue |
|---|---|---|---|
| int_low_level_systems_2 | Medium | yes | "How it uses the computer" is vague. The author must confirm the meaning (M08). |
| int_ai_applications_4 | Medium | yes | Also about checking quality, not only building with AI (M05). |
| int_automation_reliability_5 | Medium | yes | "Workspace" is unclear. The author must say what it means (M08). |
| int_security_defense_4 | Medium | yes | Also about teaching, not only security (M05). |
| int_system_design_5 | Medium | yes | Also about explaining, not only system design (M05). |
| thk_attention_to_detail_1 | Medium | yes | Asks students to rate their own skill, not a preference. |
| thk_attention_to_detail_4 | Medium | yes | Asks students to rate their own skill, not a preference. |
| thk_user_empathy_3 | Medium | yes | Asks students to rate their own skill, not a preference. |
| wrk_problem_shape_low_3 | Medium | yes | Improving things stands in for liking clear work (M05). |
| exp_server_apis | Medium | yes | The example is far from the topic it stands for. Do not read the answer as ability (M06). |
| exp_cloud_infrastructure | Medium | yes | The example is far from the topic it stands for. Do not read the answer as ability (M06). |
| scn_learning_stuck | Medium | no | Some options sound like the "good student" answer (M07). |
| cmp_sysprog_vs_sysarch | Medium | no | The original option could be read in two ways. The author must confirm the final text (M08). |
| scn_learning_new_tool | Medium | no | Some options sound like the "good student" answer (M07). |
| scn_learning_feedback | Medium | no | Some options sound like the "good student" answer (M07). |
| int_visual_interaction_design_6 | Low | yes | Shares one idea, asking users, with int_product_strategy_3 (M09). |
| int_product_strategy_3 | Low | yes | Shares one idea, asking users, with int_visual_interaction_design_6 (M09). |
| thk_technical_curiosity_3 | Low | yes | Labelled a thinking preference, but closer to an interest. |
| thk_technical_curiosity_4 | Low | yes | Labelled a thinking preference, but closer to an interest. |
| wrk_role_focus_low | Low | yes | Nearly the same as wrk_role_focus_low_3 (M09). |
| wrk_role_focus_low_3 | Low | yes | Nearly the same as wrk_role_focus_low (M09). |
| scn_poster_check | Low | no | Labelled a thinking preference, but closer to an interest. |

The handover also reports that its question quality audit fails for this bank: 30 new findings need a judgement, and 40 old judgements no longer apply. That audit is not part of this project, so it was not run here.

## Every wording change

| Question | Part | Original | Final |
|---|---|---|---|
| int_ui_frontend_1 | Question | How much would you enjoy building the buttons, menus and pages that people click on a website? | How much would you enjoy building the buttons, menus and pages of a website? |
| int_ui_frontend_2 | Question | How much would you enjoy changing how a web page reacts when someone types, clicks or scrolls? | How much would you enjoy changing how a web page reacts to typing, clicks or scrolling? |
| int_visual_interaction_design_1 | Question | How much would you enjoy sketching how the screens of an app should look and the order people move through them? | How much would you enjoy sketching an app's screens and how people move through them? |
| int_visual_interaction_design_2 | Question | How much would you enjoy watching someone try an app and noting where they get confused? | How much would you enjoy watching someone try an app to see what confuses them? |
| int_mobile_apps_1 | Question | How much would you enjoy making an app for a phone that uses things like the camera or touch gestures? | How much would you enjoy making a phone app that uses the camera or touch? |
| int_mobile_apps_2 | Question | How much would you enjoy working out how a phone app should behave when there is no internet connection? | How much would you enjoy deciding what a phone app does without an internet connection? |
| int_server_apis_1 | Question | How much would you enjoy creating the hidden rules that decide what happens when someone signs up or logs in to an app? | How much would you enjoy writing the hidden rules for signing up or logging in to an app? |
| int_server_apis_2 | Question | How much would you enjoy connecting two different apps so they can share information with each other? | How much would you enjoy connecting two apps so they can share information? |
| int_data_pipelines_1 | Question | How much would you enjoy collecting messy information from many places and cleaning it so it can be used? | How much would you enjoy collecting messy information from many places and cleaning it up? |
| int_data_pipelines_2 | Question | How much would you enjoy making sure large amounts of information are moved and stored without anything getting lost? | How much would you enjoy moving and storing lots of information without losing any? |
| int_ml_modeling_1 | Question | How much would you enjoy teaching a computer to recognise patterns by showing it many examples? | How much would you enjoy teaching a computer to recognise patterns from many examples? |
| int_ml_modeling_2 | Question | How much would you enjoy testing how often a computer's predictions turn out to be right, and trying to improve them? | How much would you enjoy testing a computer's predictions and improving them? |
| int_ai_applications_1 | Question | How much would you enjoy building a helpful app feature that uses an existing AI chat or image tool? | How much would you enjoy using an existing AI chat or image tool to build an app feature? |
| int_ai_applications_2 | Question | How much would you enjoy trying different instructions on an AI tool to find which gives the most useful answers? | How much would you enjoy trying different instructions on an AI tool to get better answers? |
| int_cloud_infrastructure_1 | Question | How much would you enjoy setting up the online computers and storage that a website needs to run? | How much would you enjoy setting up the online computers and storage for a website? |
| int_cloud_infrastructure_2 | Question | How much would you enjoy planning how a website could cope with many more visitors on a busy day? | How much would you enjoy planning how a website copes with many visitors on a busy day? |
| int_automation_reliability_1 | Question | How much would you enjoy making a repeated computer task run automatically so nobody has to do it by hand? | How much would you enjoy making a repeated computer task run automatically? |
| int_automation_reliability_2 | Question | How much would you enjoy keeping watch over a running online service and getting it working again when it stops? | How much would you enjoy watching over an online service and fixing it when it stops? |
| int_security_defense_1 | Question | How much would you enjoy looking for weak spots that someone could use to break into an app? | How much would you enjoy finding weak spots that someone could use to break into an app? |
| int_security_defense_2 | Question | How much would you enjoy working out how to protect people's accounts and information from online attacks? | How much would you enjoy protecting people's accounts and information from online attacks? |
| int_quality_testing_1 | Question | How much would you enjoy trying an app in unusual ways to find problems before its users do? | How much would you enjoy trying an app in unusual ways to find problems before users do? |
| int_quality_testing_2 | Question | How much would you enjoy writing a list of checks that confirm an app does what it promises? | How much would you enjoy writing a list of checks to confirm that an app works? |
| int_embedded_hardware_1 | Question | How much would you enjoy making a small device, like a sensor or a light, respond to the world around it? | How much would you enjoy making a small device, like a sensor or light, react to its surroundings? |
| int_embedded_hardware_2 | Question | How much would you enjoy getting software to control a physical gadget, such as a small robot or a smart lamp? | How much would you enjoy using software to control a small robot or smart lamp? |
| int_low_level_systems_1 | Question | How much would you enjoy finding out how a computer shares its memory and time between many programs at once? | How much would you enjoy finding out how a computer shares its memory between programs? |
| int_low_level_systems_2 | Question | How much would you enjoy making a program run faster by changing how it uses the computer underneath? | How much would you enjoy making a program run faster by changing how it uses the computer? |
| int_system_design_1 | Question | How much would you enjoy drawing a plan of how all the parts of a large app connect and work together? | How much would you enjoy drawing how all the parts of a large app connect? |
| int_system_design_2 | Question | How much would you enjoy comparing two ways of building a big system and deciding which trade-offs are better? | How much would you enjoy comparing two ways to build a big system, like online ticket booking? |
| int_product_strategy_1 | Question | How much would you enjoy deciding which new feature an app should build first, and explaining why? | How much would you enjoy deciding which feature an app should get first, and why? |
| int_product_strategy_2 | Question | How much would you enjoy turning what users ask for into a plan for what a team builds next? | How much would you enjoy turning users' requests into a plan for what to build next? |
| int_ui_frontend_3 | Question | How much would you enjoy making a web page look right on both a large screen and a small one? | How much would you enjoy making a web page look right on large and small screens? |
| int_ui_frontend_4 | Question | How much would you enjoy turning a drawing of a web page into a real page that works in a browser? | How much would you enjoy turning a drawing of a web page into a working page? |
| int_ui_frontend_5 | Question | How much would you enjoy making a website easier to use for someone who cannot use a mouse? | How much would you enjoy making a website easier for someone who cannot use a mouse? |
| int_ui_frontend_6 | Question | How much would you enjoy fixing a web page where a menu does not open the way people expect? | How much would you enjoy fixing a web page menu that doesn't open as expected? |
| int_visual_interaction_design_3 | Question | How much would you enjoy choosing the colours, text sizes and spacing that make an app pleasant to look at? | How much would you enjoy choosing colours, text sizes and spacing for an app? |
| int_visual_interaction_design_4 | Question | How much would you enjoy redesigning a confusing form so that people can fill it in without help? | How much would you enjoy redesigning a confusing form so it is easy to fill in? |
| int_visual_interaction_design_5 | Question | How much would you enjoy making simple paper mock-ups of an app to test ideas with people? | How much would you enjoy making simple paper versions of an app to test ideas? |
| int_visual_interaction_design_6 | Question | How much would you enjoy asking people about their daily habits to understand what they need from an app? | How much would you enjoy asking people about their habits to learn what they need from an app? |
| int_mobile_apps_3 | Question | How much would you enjoy making a phone app use the phone's location, for example to show nearby places? | How much would you enjoy making a phone app that uses your location to show nearby places? |
| int_mobile_apps_4 | Question | How much would you enjoy making an app work smoothly on many different phone models and screen sizes? | How much would you enjoy making an app work well on many different phones? |
| int_mobile_apps_5 | Question | How much would you enjoy changing a phone app so that it uses less battery while it runs? | How much would you enjoy changing a phone app so it uses less battery? |
| int_mobile_apps_6 | Question | How much would you enjoy getting a phone app ready to be published in an app store? | How much would you enjoy getting a phone app ready for an app store? |
| int_server_apis_3 | Question | How much would you enjoy writing the rules that check whether an online order is allowed to go through? | How much would you enjoy writing the rules that check if an online order can go through? |
| int_server_apis_4 | Question | How much would you enjoy making sure that two people booking the same seat at once do not cause a mistake? | How much would you enjoy making sure two people can't book the same seat at once? |
| int_server_apis_5 | Question | How much would you enjoy building the hidden part of an app that sends a message to the right person when something happens? | How much would you enjoy building the hidden part of an app that sends messages to the right person? |
| int_server_apis_6 | Question | How much would you enjoy designing how a shopping app keeps track of each person's basket behind the scenes? | How much would you enjoy planning how a shopping app remembers each person's basket behind the scenes? |
| int_data_pipelines_3 | Question | How much would you enjoy combining information from several spreadsheets into one tidy, trustworthy table? | How much would you enjoy combining several spreadsheets into one tidy, reliable table? |
| int_data_pipelines_4 | Question | How much would you enjoy deciding how a large collection of information should be organised so it is easy to find later? | How much would you enjoy organising lots of information so it is easy to search? |
| int_data_pipelines_5 | Question | How much would you enjoy tracing a wrong number in a report back through the information to where it came from? | How much would you enjoy tracing a wrong number in a report back to its source? |
| int_data_pipelines_6 | Question | How much would you enjoy preparing a large collection of information so that other people can use it in their own work? | How much would you enjoy preparing a large collection of information for others to use? |
| int_ml_modeling_3 | Question | How much would you enjoy choosing which examples to show a computer so that it learns fairly? | How much would you enjoy choosing a fair mix of examples for a computer to learn from? |
| int_ml_modeling_4 | Question | How much would you enjoy finding out why a computer that learned from examples keeps making the same kind of mistake? | How much would you enjoy finding out why a computer that learned from examples repeats a mistake? |
| int_ml_modeling_5 | Question | How much would you enjoy running experiments to see whether more examples help a computer learn better? | How much would you enjoy testing whether more examples help a computer learn better? |
| int_ml_modeling_6 | Question | How much would you enjoy teaching a computer to predict something, such as tomorrow's weather, from past records? | How much would you enjoy teaching a computer to predict something, like tomorrow's weather, from past records? |
| int_ai_applications_3 | Question | How much would you enjoy adding a feature to an app that summarises long text using an existing AI tool? | How much would you enjoy using an existing AI tool to summarise long text in an app? |
| int_ai_applications_4 | Question | How much would you enjoy checking whether an AI tool's answers are accurate before they are shown to users? | How much would you enjoy checking an AI tool's answers before users see them? |
| int_ai_applications_5 | Question | How much would you enjoy setting the limits on what an AI chat assistant in an app should say to users? | How much would you enjoy setting limits on what an AI chat assistant should say? |
| int_ai_applications_6 | Question | How much would you enjoy connecting an AI tool to a club's own documents so it can answer questions about them? | How much would you enjoy connecting an AI tool to a club's documents so it can answer questions? |
| int_cloud_infrastructure_3 | Question | How much would you enjoy choosing where an app's information is stored online so it stays safe if one computer fails? | How much would you enjoy storing an app's information online so it stays safe if a computer fails? |
| int_cloud_infrastructure_4 | Question | How much would you enjoy comparing the costs of different ways to run a website online? | How much would you enjoy comparing the cost of ways to run a website online? |
| int_cloud_infrastructure_5 | Question | How much would you enjoy making a website load quickly for visitors in many different countries? | How much would you enjoy making a website load quickly in many countries? |
| int_cloud_infrastructure_6 | Question | How much would you enjoy deciding how much online computer power and storage a new app needs? | How much would you enjoy deciding how much online computer power and storage an app needs? |
| int_automation_reliability_3 | Question | How much would you enjoy setting up checks that run automatically every time someone changes an app? | How much would you enjoy setting up automatic checks for every change to an app? |
| int_automation_reliability_4 | Question | How much would you enjoy setting up alerts that warn a team before an online service runs into trouble? | How much would you enjoy setting up alerts that warn a team before an online service fails? |
| int_automation_reliability_5 | Question | How much would you enjoy writing instructions that let a computer prepare a new workspace the same way every time? | How much would you enjoy writing instructions so a computer sets up a new workspace the same way every time? |
| int_automation_reliability_6 | Question | How much would you enjoy investigating why an online service stopped, so that the same problem does not happen again? | How much would you enjoy finding out why an online service stopped, so it doesn't happen again? |
| int_security_defense_3 | Question | How much would you enjoy imagining how a trickster might misuse an app, so the app can be made safer? | How much would you enjoy imagining how a dishonest person might misuse an app, to make it safer? |
| int_security_defense_4 | Question | How much would you enjoy teaching people how to spot fake messages that try to steal their passwords? | How much would you enjoy teaching people to spot fake messages that try to steal passwords? |
| int_security_defense_5 | Question | How much would you enjoy checking who is allowed to see private information in an app, and closing any gaps? | How much would you enjoy checking who can see private information in an app, and closing gaps? |
| int_security_defense_6 | Question | How much would you enjoy following clues to work out how an attacker got into a computer system? | How much would you enjoy following clues to find out how an attacker got into a computer? |
| int_quality_testing_3 | Question | How much would you enjoy checking that an app still works after someone changes it? | How much would you enjoy checking that an app still works after a change? |
| int_quality_testing_4 | Question | How much would you enjoy describing a problem so clearly that someone else can make it happen again and fix it? | How much would you enjoy describing a problem so clearly that others can repeat it and fix it? |
| int_quality_testing_5 | Question | How much would you enjoy deciding what "working correctly" should mean for an app before it is built? | How much would you enjoy deciding what "working correctly" means before an app is built? |
| int_quality_testing_6 | Question | How much would you enjoy comparing what an app actually does with what its instructions say it should do? | How much would you enjoy comparing what an app does with what its instructions say? |
| int_embedded_hardware_3 | Question | How much would you enjoy reading measurements from a sensor, such as a thermometer, and using them in a small program? | How much would you enjoy using measurements from a sensor, like a thermometer, in a small program? |
| int_embedded_hardware_5 | Question | How much would you enjoy building a device that sends information about a garden or a room to a phone? | How much would you enjoy building a device that sends garden or room information to a phone? |
| int_embedded_hardware_6 | Question | How much would you enjoy finding out why a small electronic gadget behaves differently from what you expected? | How much would you enjoy finding out why a small electronic gadget doesn't work as expected? |
| int_low_level_systems_3 | Question | How much would you enjoy learning what happens inside a computer from the moment you press the power button? | How much would you enjoy learning what happens inside a computer when you turn it on? |
| int_low_level_systems_4 | Question | How much would you enjoy finding out exactly where a slow program spends its time? | How much would you enjoy finding out which part of a program makes it slow? |
| int_low_level_systems_5 | Question | How much would you enjoy building a tool that other programmers use to create their own programs? | How much would you enjoy building a tool that other programmers use to make programs? |
| int_low_level_systems_6 | Question | How much would you enjoy working out how a computer stores files so that they are not lost or damaged? | How much would you enjoy finding out how a computer stores files without losing or damaging them? |
| int_system_design_3 | Question | How much would you enjoy deciding how a big app should be split into smaller parts that different teams can build? | How much would you enjoy deciding how to split a big app into parts for different teams? |
| int_system_design_4 | Question | How much would you enjoy planning how a large system should keep working when one of its parts breaks? | How much would you enjoy planning how a large system keeps working when one part breaks? |
| int_system_design_5 | Question | How much would you enjoy explaining to a team why a large system should be organised in a certain way? | How much would you enjoy explaining why a large system should be organised in a certain way? |
| int_system_design_6 | Question | How much would you enjoy setting rules that all the teams building one large system follow so the parts fit together? | How much would you enjoy setting rules so that parts built by different teams fit together in one large system? |
| int_product_strategy_4 | Question | How much would you enjoy deciding what the first, simple version of a new app should include and leave out? | How much would you enjoy deciding what the first version of an app should include and leave out? |
| int_product_strategy_5 | Question | How much would you enjoy checking whether a new feature actually helped the people it was built for? | How much would you enjoy checking whether a new feature really helped its users? |
| thk_analytical_thinking_1 | Question | When something goes wrong, I like to find out what caused it before trying to fix it. | When something goes wrong, I like to find the cause before fixing it. |
| thk_analytical_thinking_2 | Question | I enjoy comparing pieces of information to spot a pattern that explains what is happening. | I enjoy comparing information to spot a pattern that explains what is happening. |
| thk_creative_thinking_1 | Question | I like coming up with several different ideas before choosing one. | I like coming up with several ideas before choosing one. |
| thk_creative_thinking_2 | Question | I enjoy finding an unusual way to do something that is usually done the same way. | I enjoy finding unusual ways to do everyday things. |
| thk_logical_thinking_1 | Question | I like explanations that go step by step, where each step follows from the one before. | I like explanations where each step follows from the one before. |
| thk_logical_thinking_2 | Question | I enjoy working out what must be true when I am given a few clear rules. | I enjoy using clear rules to work out what must be true. |
| thk_systematic_thinking_1 | Question | Before starting a big task, I like to plan the steps in order. | I like to plan the steps before starting a big task. |
| thk_systematic_thinking_2 | Question | I like turning something I do often into a routine that I can repeat the same way each time. | I like turning things I do often into a routine. |
| thk_attention_to_detail_1 | Question | I tend to notice small mistakes, like a wrong date or a missing word, that other people miss. | I often notice small mistakes that others miss, like a wrong date. |
| thk_attention_to_detail_2 | Question | I like going over my work one more time before I call it finished. | I like checking my work once more before I finish. |
| thk_user_empathy_1 | Question | When I use an app or fill in a form, I often think about how confusing it might be for someone else. | When I use an app, I often think about how confusing it might be for others. |
| thk_user_empathy_2 | Question | Before I make something for another person, I like to imagine what they will need from it. | Before I make something for someone, I like to imagine their needs. |
| thk_technical_curiosity_1 | Question | I often wonder how the apps and devices I use actually work inside. | I often wonder how my apps and devices work inside. |
| thk_technical_curiosity_2 | Question | When a gadget or app stops working, I am curious to find out why. | When a gadget or app stops working, I want to know why. |
| thk_collaboration_communication_1 | Question | I enjoy explaining an idea so that someone new to it can understand. | I enjoy explaining ideas to people who are new to them. |
| thk_collaboration_communication_2 | Question | I like working on a task together with other people. | I like working on tasks with other people. |
| thk_analytical_thinking_3 | Question | I like looking at results or numbers to understand why something happened. | I like using results or numbers to understand why something happened. |
| thk_analytical_thinking_4 | Question | When I read a claim, I like checking whether the evidence really supports it. | When I read a claim, I like to check the evidence. |
| thk_analytical_thinking_5 | Question | I enjoy breaking a big problem into smaller pieces to see which piece causes trouble. | I enjoy breaking a big problem into parts to find the cause. |
| thk_creative_thinking_4 | Question | When a plan fails, I enjoy thinking of a completely different approach. | When a plan fails, I enjoy thinking of a very different one. |
| thk_logical_thinking_3 | Question | I enjoy puzzles where every clue has to fit with every other clue. | I enjoy puzzles where all the clues must fit together. |
| thk_logical_thinking_4 | Question | I like spotting when an argument jumps to a conclusion that was never shown. | I like spotting when a conclusion doesn't follow from the reasons. |
| thk_logical_thinking_5 | Question | I prefer decisions that follow clear rules that everyone can check. | I prefer decisions that follow clear rules everyone can check. |
| thk_systematic_thinking_3 | Question | I like keeping my files, notes or belongings organised so I can find them quickly. | I like keeping my files or belongings organised so I can find them. |
| thk_systematic_thinking_4 | Question | I like to see how all the steps of a process connect before changing one of them. | Before changing one step, I like to see how all the steps connect. |
| thk_systematic_thinking_5 | Question | I enjoy creating checklists that I or others can follow. | I enjoy making checklists to follow. |
| thk_attention_to_detail_3 | Question | I like checking that numbers or names are exactly right before sharing them. | I like checking that numbers and names are exactly right. |
| thk_attention_to_detail_4 | Question | Small inconsistencies, like two spellings of the same name, catch my eye. | I notice small differences, like the same name spelled two ways. |
| thk_attention_to_detail_5 | Question | I enjoy proofreading something until I am sure it is correct. | I enjoy checking writing until I am sure it is correct. |
| thk_user_empathy_3 | Question | I notice when someone around me is struggling to use a device or a website. | I notice when someone is struggling to use a device or website. |
| thk_user_empathy_4 | Question | I like asking people how something feels to use rather than guessing. | I like asking people how something feels to use, not guessing. |
| thk_technical_curiosity_4 | Question | When I hear about a new kind of technology, I want to try it out myself. | When I hear about new technology, I want to try it myself. |
| thk_technical_curiosity_5 | Question | I like taking things apart, on screen or in real life, to see how they are put together. | I like taking things apart to see how they are made. |
| thk_collaboration_communication_3 | Question | I like sharing my ideas in a group and hearing what others think of them. | I like sharing ideas in a group and hearing what others think. |
| thk_collaboration_communication_4 | Question | I enjoy writing or presenting so that other people can follow my thinking. | I enjoy writing or presenting so others can follow my thinking. |
| thk_collaboration_communication_5 | Question | I like working with people whose skills are different from mine. | I like working with people who have different skills from mine. |
| wrk_output_visibility_high | Question | I would like work where people can directly see and use what I made. | I would like work where people can see and use what I made. |
| wrk_output_visibility_low | Question | I would be happy working on hidden parts that make things run, even if nobody sees them. | I would be happy working on hidden parts of a project that nobody sees. |
| wrk_work_rhythm_high | Question | I would enjoy days where I respond quickly to surprises and urgent problems. | I would enjoy days full of surprises and urgent problems. |
| wrk_work_rhythm_low | Question | I would prefer days that follow a plan, where I know what I will work on. | I would prefer planned days, where I know what to expect. |
| wrk_problem_shape_high | Question | I would enjoy problems where nobody knows the answer yet and I have to explore. | I would enjoy exploring problems that nobody has answered yet. |
| wrk_problem_shape_low | Question | I would prefer tasks with a clear goal and a clear way to know when they are done. | I would prefer tasks with a clear goal and a clear finish. |
| wrk_scope_high | Question | I would like to work on many different parts of a project rather than just one. | I would like to work on many parts of a project, not just one. |
| wrk_scope_low | Question | I would like to become the go-to person for one specific area by going deep into it. | I would like to know one area so well that people ask me about it. |
| wrk_role_focus_high | Question | I would like to spend much of my time helping a group decide what to do and who does what. | I would like to help a group decide what to do and who does it. |
| wrk_role_focus_low | Question | I would like to spend most of my time making things myself rather than organising others. | I would like to spend most of my time making things, not organising others. |
| wrk_feedback_horizon_high | Question | I would be happy working on something for months before finding out whether it worked. | I would be happy to work for months before seeing if something worked. |
| wrk_feedback_horizon_low | Question | I like seeing the result of my work straight away, within minutes or hours. | I like seeing the results of my work within minutes or hours. |
| wrk_output_visibility_high_3 | Question | I would like to be able to show friends or family the things I work on. | I would like to show friends or family my work. |
| wrk_output_visibility_low_2 | Question | I would enjoy improving the inner workings of a system more than its appearance. | I would enjoy improving how a system works inside more than how it looks. |
| wrk_output_visibility_low_3 | Question | I would rather solve a tricky hidden problem than make something that looks impressive. | I would rather solve a hidden problem than make something that looks impressive. |
| wrk_work_rhythm_high_2 | Question | I would enjoy a job where each day brings something unexpected. | I would enjoy a job where every day brings something unexpected. |
| wrk_work_rhythm_high_3 | Question | I would like being the person who is called when something urgent breaks. | I would like to be the person people call when something urgent breaks. |
| wrk_work_rhythm_low_2 | Question | I would like to plan my week and then follow that plan. | I would like to plan my week and follow the plan. |
| wrk_work_rhythm_low_3 | Question | I work best when I can focus on one task for a long time without interruptions. | I work best when I focus on one task without interruptions. |
| wrk_problem_shape_high_2 | Question | I would enjoy working on questions that might have more than one good answer. | I would enjoy questions with more than one good answer. |
| wrk_problem_shape_low_2 | Question | I like knowing exactly what is expected of me before I start. | I like to know exactly what is expected before I start. |
| wrk_problem_shape_low_3 | Question | I would enjoy improving something that already exists more than inventing something new. | I would enjoy improving something that exists more than inventing something new. |
| wrk_scope_high_2 | Question | I would enjoy learning a little about many different tools rather than mastering one. | I would enjoy learning a little about many tools more than mastering one. |
| wrk_scope_high_3 | Question | I would like a role where I help with whatever part of a project needs me most. | I would like to help with whatever part of a project needs me. |
| wrk_scope_low_3 | Question | I like to keep working on the same kind of problem until I know it inside out. | I like working on one kind of problem until I know it really well. |
| wrk_role_focus_high_2 | Question | I would enjoy making the final decision when a team has to choose between options. | I would enjoy making the final decision for a team. |
| wrk_role_focus_high_3 | Question | I would like to spend time talking with different people to keep a project moving. | I would like to talk with people to keep a project moving. |
| wrk_role_focus_low_3 | Question | I would like a job where most of my day is spent creating things rather than in meetings. | I would like to spend my workday creating things, not in meetings. |
| wrk_feedback_horizon_high_2 | Question | I would enjoy working towards a big goal that will take a year or more to reach. | I would enjoy working on a big goal for a year or more. |
| wrk_feedback_horizon_high_3 | Question | I would be patient with a project whose results only show up much later. | I would be patient with a project that shows results much later. |
| wrk_feedback_horizon_low_2 | Question | I like getting quick feedback so I know straight away whether I am on the right track. | I like quick feedback that shows if I am on the right track. |
| wrk_feedback_horizon_low_3 | Question | I would enjoy tasks that I can finish and check within a single day. | I would enjoy tasks that I can finish in one day. |
| lrn_rating_1 | Question | When something new is hard to understand, I keep trying different ways to learn it. | When something new is hard, I try different ways to learn it. |
| lrn_rating_2 | Question | I see mistakes as a normal part of learning something new. | I see mistakes as a normal part of learning. |
| lrn_rating_3 | Question | I enjoy learning skills that are completely new to me. | I enjoy learning completely new skills. |
| lrn_rating_4 | Question | When I get something wrong while learning, I try to understand why. | When I make a mistake while learning, I try to understand why. |
| lrn_rating_5 | Question | I am willing to keep practising something until it becomes easier. | I am willing to keep practising until something gets easier. |
| exp_ui_frontend | Question | Have you ever made or changed a web page, for example in a class, a tutorial or just for fun? | Have you ever made or changed a web page? |
| exp_visual_interaction_design | Question | Have you ever designed a poster, a slide layout or an app screen for other people to use? | Have you ever designed a poster, slides or an app screen for others? |
| exp_data_pipelines | Question | Have you ever organised information in a spreadsheet, for example sorting or tidying a list? | Have you ever sorted or tidied information in a spreadsheet? |
| exp_embedded_hardware | Question | Have you ever built a simple electronics or robotics project, such as a kit? | Have you ever built a simple electronics or robotics project? |
| exp_product_strategy | Question | Have you ever planned a group project or event and decided what should be done first? | Have you ever planned a group project and decided what to do first? |
| exp_mobile_apps | Question | Have you ever tried a tool for making your own phone app, for example in a class or a tutorial? | Have you ever tried a tool for making your own phone app? |
| exp_server_apis | Question | Have you ever set up an online form or survey that collects answers from other people? | Have you ever made an online form or survey? |
| exp_ml_modeling | Question | Have you ever tried a beginner activity where a computer learns from examples, such as sorting pictures? | Have you ever tried an activity where a computer learns from examples? |
| exp_ai_applications | Question | Have you ever used an AI chat or image tool to help with a project? | Have you ever used an AI chat or image tool for a project? |
| exp_cloud_infrastructure | Question | Have you ever shared files with other people using an online storage service? | Have you ever shared files with others using online storage? |
| exp_automation_reliability | Question | Have you ever set something up to happen automatically, such as a scheduled reminder? | Have you ever set something up to happen automatically, like a reminder? |
| exp_security_defense | Question | Have you ever changed the security settings of an account, such as turning on two-step sign-in? | Have you ever changed an account's security settings, like two-step sign-in? |
| exp_quality_testing | Question | Have you ever reported a problem you found in an app or a game? | Have you ever reported a problem in an app or a game? |
| exp_low_level_systems | Question | Have you ever looked at your computer's task manager or settings to see what is running? | Have you ever checked which programs are running on your computer? |
| exp_system_design | Question | Have you ever drawn a diagram showing how the parts of something connect, such as the steps of a process? | Have you ever drawn a diagram of how parts connect, like the steps of a process? |
| cmp_ai_vs_ml | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `use_ai_tool` | Using an existing AI tool to build a helpful feature in an app | Using an existing AI tool to build an app feature |
|  | Option `train_model` | Teaching a computer to spot patterns by training it on many examples | Teaching a computer to spot patterns from many examples |
| cmp_cloud_vs_devops | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `set_up_infrastructure` | Setting up the online computers and networks that an app runs on | Setting up the online computers and networks for an app |
|  | Option `automate_releases` | Making the steps of releasing an app update happen automatically and reliably | Making app updates go out automatically and reliably |
| cmp_web_vs_mobile | Question | Which of these would you rather make? | Which would you rather make? |
|  | Option `website` | A website that people open in a browser | A website people open in a browser |
|  | Option `phone_app` | An app that people install on their phone | An app people install on their phone |
| pick_activities | Option `find_bugs` | Finding problems in an app before it is released | Finding problems in an app before release |
|  | Option `choose_features` | Deciding which features an app should have | Deciding which features an app needs |
| scn_timetable_problem | Scenario | The day before a school event, the shared online timetable suddenly shows the wrong times. | The day before a school event, the shared online timetable is wrong. |
|  | Option `find_cause` | Find out what changed to cause the problem | Find out what caused it |
|  | Option `ask_people` | Ask the people using the timetable what they need to know right now | Ask people what they need to know right now |
|  | Option `make_plan` | Make a step-by-step plan for fixing it and checking it | Make a step-by-step plan to fix and check it |
|  | Option `new_idea` | Think of a quick new way to share the right times | Think of a new way to share the right times |
| scn_project_role | Scenario | Your team is making a website for a local club, and everyone can choose their job. | Your team is making a website for a local club. |
|  | Option `every_part` | Work a little on every part, so all the pieces fit together | Work a little on every part so everything fits together |
|  | Option `one_part` | Take one part and make it really excellent | Take one part and make it excellent |
| scn_learning_stuck | Scenario | You are following an online video to learn something new, and halfway through you get stuck. | You are learning from an online video, and you get stuck. |
|  | Option `try_another_way` | Look for another explanation or ask someone, then try again | Find another explanation or ask someone, then try again |
|  | Option `come_back_later` | Take a break and come back to it another day | Take a break and come back another day |
|  | Option `move_on` | Move on to learning something else instead | Move on and learn something else |
| cmp_sysprog_vs_sysarch | Question | Which of these would you rather spend an afternoon on? | Which would you rather spend an afternoon on? |
|  | Option `plan_whole_system` | Planning how many programs should connect into one large system | Planning how to connect many programs into one large system |
| cmp_qa_vs_devops | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `design_checks` | Designing checks that show whether an app does what it should | Designing checks that show whether an app works as it should |
|  | Option `automate_running` | Making an app's updates and monitoring run automatically | Making an app update and check itself automatically |
| cmp_build_vs_design | Question | Which of these would you rather do? | Which would you rather do? |
|  | Option `design_screen` | Design how the page should look and flow before it is built | Design how a web page looks and flows |
| cmp_design_vs_product | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `shape_experience` | Deciding how an app should look and feel to use | Deciding how an app looks and feels to use |
|  | Option `choose_direction` | Deciding which problems an app should solve and in what order | Deciding which problems an app should solve first |
| cmp_security_vs_testing | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `stop_attackers` | Finding ways a dishonest person could break into an app | Finding ways someone dishonest could break into an app |
|  | Option `confirm_correct` | Checking that an app gives the right results for honest users | Checking that an app gives honest users the right results |
| cmp_logic_vs_data | Question | Which of these would you rather work on? | Which would you rather work on? |
|  | Option `app_rules` | The rules that decide what an app does when someone uses it | Rules that decide what an app does |
|  | Option `move_information` | Moving large amounts of information safely from one place to another | Moving large amounts of information safely |
| cmp_device_vs_computer | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `physical_device` | Making a physical gadget, like a sensor or a small robot, do something useful | Making a gadget, like a sensor or small robot, do something useful |
|  | Option `computer_inside` | Understanding and improving how a computer runs many programs at once | Improving how a computer runs many programs at once |
| cmp_learning_vs_data | Question | Which of these would you rather do? | Which would you rather do? |
|  | Option `prepare_information` | Make sure the examples are complete, tidy and delivered on time | Make sure the examples are complete and tidy |
| cmp_capacity_vs_protection | Question | Which of these sounds more interesting to you? | Which sounds more interesting to you? |
|  | Option `enough_capacity` | Making sure an online service has enough computers to handle its visitors | Making sure an online service has enough computers for its visitors |
|  | Option `keep_out_intruders` | Making sure only the right people can get into an online service | Making sure only the right people can use an online service |
| cmp_app_layer | Option `visible_part` | The part people see and click on | The part people see and click |
|  | Option `hidden_part` | The hidden part that stores information and applies the rules | The hidden part that stores information and applies rules |
| cmp_ai_use_vs_decide | Question | An app is getting a new AI feature. Which job would you rather have? | An app is getting a new AI feature. Which job would you prefer? |
|  | Option `make_ai_work` | Getting the AI tool to work well inside the app | Making the AI tool work well inside the app |
|  | Option `decide_ai_use` | Deciding whether users really need the feature and what it should do | Deciding whether users need it and what it should do |
| scn_slow_app | Scenario | A homework-sharing app that your class uses has become very slow. | Your class's homework-sharing app has become very slow. |
|  | Option `measure_first` | Look at when it is slow and find out what is causing it | Find out when and why it is slow |
|  | Option `check_in_order` | Go through each step of using the app, one by one, in order | Check each step of using the app in order |
|  | Option `ask_classmates` | Ask classmates which parts of the app matter most to them | Ask classmates which parts matter most to them |
|  | Option `imagine_redesign` | Imagine a different way the app could work that avoids the problem | Imagine a new way for the app to work |
| scn_group_disagree | Scenario | Your project group cannot agree on how to present your work. | Your group cannot agree on how to present your project. |
|  | Option `help_agree` | Help everyone say what they want and find a plan the group accepts | Help everyone share their view and agree on a plan |
|  | Option `reason_it_out` | List the facts and work out which option follows from them | List the facts and work out which option follows |
|  | Option `think_of_audience` | Think about which option the audience would find easiest to follow | Think about which option the audience would understand best |
| scn_new_gadget | Scenario | You have just been given a gadget you have never seen before. | You get a gadget you have never seen before. |
|  | Option `read_carefully` | Read the instructions carefully so nothing is missed | Read the instructions carefully |
|  | Option `set_up_steps` | Set it up step by step in a sensible order | Set it up step by step |
|  | Option `show_friend` | Show it to a friend and work it out together | Work it out together with a friend |
| scn_poster_check | Scenario | You are helping finish a poster for a school event that will be printed tomorrow. | You are helping finish a school event poster. It prints tomorrow. |
|  | Option `make_it_stand_out` | Come up with an eye-catching idea for the design | Think of an eye-catching design idea |
|  | Option `find_patterns` | Look at last year's posters to see which ones worked best | Look at which of last year's posters worked best |
| scn_launch_day | Scenario | A club's new website goes live tomorrow, and you can choose your role for the day. | A club's new website goes live tomorrow. |
|  | Option `on_call` | Stay ready to fix any surprise problem the moment it appears | Be ready to fix surprise problems |
|  | Option `follow_checklist` | Work through a prepared checklist at a steady pace | Work steadily through a checklist |
| scn_visible_or_hidden | Option `saving_bookings` | Make sure every booking is saved correctly behind the scenes | Make sure bookings are saved correctly behind the scenes |
| scn_open_or_clear | Scenario | A teacher offers you two possible projects. | A teacher offers you two projects. |
|  | Question | Which project would you choose? There is no right answer. | Which would you choose? There is no right answer. |
|  | Option `open_question` | Explore an open question where nobody knows what you will find | Explore a question nobody knows the answer to |
|  | Option `clear_brief` | Complete a project with a clear goal and a clear finish line | Complete a project with a clear goal and finish |
| scn_team_role | Scenario | Your group is making a short video for a competition. | Your group is making a video for a competition. |
|  | Option `coordinate_group` | Organise the group, decide who does what and keep everyone on track | Organise who does what and keep the group on track |
| scn_long_or_quick | Option `long_project` | A project that takes a whole year before you know whether it worked | A year-long project that shows at the end if it worked |
|  | Option `quick_projects` | A series of small projects where you see the result each week | Several small projects with results each week |
| scn_club_app_first | Scenario | A local sports club wants its own app and asks you to help. | A local sports club wants its own app. |
|  | Option `draw_screens` | Drawing what the screens should look like | Drawing how the screens should look |
|  | Option `member_rules` | Creating the rules for members signing up and booking | Making the rules for how members sign up and book |
|  | Option `where_it_runs` | Setting up the online computers the app will run on | Setting up the online computers for the app |
| scn_robot_team | Option `test_robot` | Testing the robot in many situations to find what goes wrong | Testing the robot to find problems |
|  | Option `plan_robot` | Planning how all the robot's parts should work together | Planning how all the robot's parts work together |
| scn_learning_new_tool | Scenario | You start learning a new computer tool, and the first lesson is harder than you expected. | The first lesson on a new computer tool is harder than you expected. |
|  | Option `keep_practising` | Keep practising a little each day until it feels easier | Practise a little each day |
|  | Option `ask_for_help` | Ask a friend or teacher to explain the hard part | Ask a friend or teacher to explain |
|  | Option `stop_learning` | Stop and choose a different tool to learn | Stop and learn a different tool |
| scn_learning_feedback | Scenario | You hand in a practice task and it comes back with many corrections. | Your practice task comes back with many corrections. |
|  | Option `use_corrections` | Go through the corrections and try the task again | Go through the corrections and try again |
|  | Option `try_later` | Put it aside and try again another day | Try again another day |
|  | Option `leave_it` | Leave the task and move on to something else | Leave it and move on to something else |
| pick_behind_scenes | Question | Which of these behind-the-scenes jobs would you like to try? Choose up to two, or "None of these". | Which of these jobs would you like to try? Choose up to two, or "None of these". |
|  | Option `app_logic` | Writing the rules an app follows when people use it | Writing the rules an app follows |
|  | Option `online_computers` | Setting up the online computers an app runs on | Setting up the online computers for an app |
| pick_ai_and_data | Option `use_ai_feature` | Adding an AI tool to an app so it can answer questions | Adding an AI tool to an app to answer questions |
|  | Option `train_predictor` | Teaching a computer to predict something from examples | Teaching a computer to make predictions from examples |
|  | Option `clean_information` | Cleaning and organising a large collection of information | Cleaning and organising lots of information |
|  | Option `phone_feature` | Adding a new feature to a phone app | Adding a feature to a phone app |
| pick_thinking_ways | Question | Which of these describe how you like to tackle a problem? Choose up to three, or "None of these". | How do you like to tackle a problem? Choose up to three, or "None of these". |
|  | Option `step_by_step` | Reasoning step by step | Working things out one logical step at a time |
|  | Option `make_a_plan` | Making an ordered plan | Making an organised plan |
