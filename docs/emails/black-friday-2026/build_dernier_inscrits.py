# "Last day" e-mail for accounts created without a plan (FR): same design as
# build_dernier.py, the button opens their account with the offer prices, and
# a second link points to the demo for those who are not sure yet.
import copy, json
import build_dernier as B

C = copy.deepcopy(B.C['fr'])
C.update(
  subject='Cyber Monday : votre compte Cantia à -54 % jusqu’à minuit',
  preheader='Vous avez créé votre compte sans choisir de plan. Jusqu’à ce soir minuit, c’est jusqu’à -54 % à vie.',
  p1='Vous avez créé votre compte Cantia, mais vous n’avez pas encore choisi de plan. Bonne nouvelle : c’est le Cyber Monday, le dernier jour de notre offre. <b>Ce soir à minuit</b>, elle s’arrête.',
  p2='Choisissez votre plan aujourd’hui et ce prix reste le vôtre tant que vous gardez l’abonnement, même quand nos tarifs augmenteront.',
  cta='Choisir mon plan avant minuit',
  p3='Pas encore sûr ? <a href="https://demo.cantia.ch/?utm_source=email&utm_medium=email&utm_campaign=bf2026-dernier-jour-inscrits">Essayez la démo</a> en deux minutes, sans rien installer.',
  p5='Une question avant ce soir ? Répondez simplement à ce mail, nous vous répondons dans la journée.',
  foot='Vous recevez ce mail parce que vous avez créé un compte sur cantia.ch. Pour ne plus recevoir nos offres, répondez « stop ».')
B.C['fr'] = C
LOGIN = 'https://app.cantia.ch/login?offer=BF2026&locale=fr&utm_source=email&utm_medium=email&utm_campaign=bf2026-dernier-jour-inscrits'
B.LINK = LOGIN
B.LOGIN = LOGIN
open('black-friday-dernier-jour-inscrits-fr.html', 'w').write(B.html('fr'))
open('black-friday-dernier-jour-inscrits-fr.txt', 'w').write(B.text('fr'))
print(C['subject'])
