/** Ready to paste in a chat. The code goes along only while nobody has used it. */
export function clientMessage(link: string, code: string | null, language: 'pt' | 'en'): string {
  if (language === 'en') return `You can follow your order here:\n${link}`
    + (code ? `\n\nTo see all your orders with me in your own BraFurries account, use this code: ${code}\nIt works only once, so keep it to yourself.` : '');
  return `Dá para acompanhar sua encomenda por aqui:\n${link}`
    + (code ? `\n\nPara ver todas as suas encomendas comigo na sua conta da BraFurries, use este código: ${code}\nEle vale uma vez só, então não repasse.` : '');
}
