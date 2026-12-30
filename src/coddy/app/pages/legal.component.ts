import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

/**
 * Coddy privacy policy and terms of use (public URLs for the Discord
 * application/verification form). Text is static on purpose: changes go
 * through review like any other code, with the date updated below.
 */
@Component({
  selector: 'coddy-legal',
  standalone: true,
  imports: [RouterLink],
  template: `
    <article class="mx-auto max-w-3xl px-6 py-14 text-gray-700">
      <p class="text-sm font-bold uppercase tracking-widest text-braCyan">Coddy · BraFurries</p>
      @if (doc === 'privacy') {
        <h1 class="mt-2 font-amaranth text-4xl font-bold text-braDark">Política de Privacidade do Coddy</h1>
      } @else {
        <h1 class="mt-2 font-amaranth text-4xl font-bold text-braDark">Termos de Uso do Coddy</h1>
      }
      <p class="mt-2 text-sm text-gray-500">Última atualização: {{ updated }}</p>

      <nav class="mt-6 flex gap-2 text-sm" aria-label="Documentos">
        <a routerLink="/privacidade" class="rounded-xl px-3 py-1.5 font-bold no-underline"
           [class]="doc === 'privacy' ? 'bg-braDark text-white' : 'bg-gray-100 text-gray-700 hover:text-braPurple'">Privacidade</a>
        <a routerLink="/termos" class="rounded-xl px-3 py-1.5 font-bold no-underline"
           [class]="doc === 'terms' ? 'bg-braDark text-white' : 'bg-gray-100 text-gray-700 hover:text-braPurple'">Termos de Uso</a>
      </nav>

      <div class="legal mt-8 space-y-8 leading-relaxed">
        @if (doc === 'privacy') {
          <section>
            <p>O Coddy é um bot para Discord oferecido pela <strong>BraFurries</strong>, comunidade furry brasileira. Esta política explica quais dados o Coddy e o site <strong>coddy.brafurries.com.br</strong> tratam, para quê, com quem são compartilhados e como você pode exercer seus direitos previstos na Lei Geral de Proteção de Dados (LGPD). O site principal da BraFurries tem <a href="https://brafurries.com.br/privacidade" target="_blank" rel="noopener noreferrer">política própria</a>.</p>
            <p class="mt-3">Cada servidor decide quais recursos do Coddy ativar. Por isso, nem todos os dados abaixo são tratados em todos os servidores.</p>
          </section>

          <section>
            <h2>1. Dados que tratamos</h2>
            <ul>
              <li><strong>Identificação no Discord:</strong> ID, nome de usuário, nome exibido e avatar; cargos e entradas e saídas nos servidores onde o Coddy está.</li>
              <li><strong>Atividade nos servidores</strong>, conforme os recursos ativos: XP e nível (calculados pela quantidade de mensagens e pelo tempo em canais de voz, não pelo que você escreve), moedas e compras na loja, cargos temporários, sorteios, recordes de tempo em voz e data de aniversário, se você informar.</li>
              <li><strong>Jogos:</strong> se o servidor ativar os recordes de jogo ou “jogos em alta”, o nome do jogo que o Discord mostra no seu status enquanto você joga, e o tempo jogado.</li>
              <li><strong>Conteúdo de mensagens:</strong> lido no momento em que a mensagem é enviada, editada ou apagada, para registrar edições e exclusões no canal de logs do servidor (quando a equipe configura), reconhecer palavras-gatilho e comandos com prefixo e fazer verificações da portaria. O Coddy <strong>não guarda o texto das suas mensagens</strong> no banco de dados; os registros de log ficam no canal do próprio servidor, sob controle da equipe dele.</li>
              <li><strong>Formulários e portaria:</strong> as respostas que você envia quando o servidor usa fichas de entrada ou formulários.</li>
              <li><strong>Moderação:</strong> advertências, punições e motivos registrados pela equipe do servidor.</li>
              <li><strong>Falhas de comandos:</strong> quando um comando falha, guardamos o código da ocorrência, seu ID e os IDs do servidor e do canal, o comando e o tipo do erro, por até 90 dias, para corrigir o problema e, se a equipe decidir, avisar você por mensagem direta. Não guardamos o que você digitou no comando.</li>
              <li><strong>Estatísticas de uso:</strong> contagem de comandos usados por servidor, sem identificar quem usou.</li>
              <li><strong>Estatísticas de navegação (opcionais):</strong> com sua autorização, o Google Analytics mede visitas às páginas públicas, origem do acesso, dispositivo e região aproximada por cookies de estatísticas. Não é usado para publicidade ou para identificar contas e áreas autenticadas. Você pode recusar ou alterar a escolha em “Preferências de cookies” nas páginas públicas. A preferência vale também para BraFurries e Creators por até 180 dias. Veja a <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">política de privacidade do Google</a>.</li>
              <li><strong>Site:</strong> dados da sua conta e da sessão quando você entra com Discord ou com sua conta BraFurries.</li>
            </ul>
          </section>

          <section>
            <h2>2. Para que usamos</h2>
            <p>Para fazer os recursos do Coddy funcionarem nos servidores, mostrar e permitir configurar esses recursos no site, manter a segurança das comunidades, corrigir falhas e entender, de forma agregada, como o Coddy é usado.</p>
          </section>

          <section>
            <h2>3. Inteligência artificial</h2>
            <p>Se o servidor ativar a IA do Coddy e alguém mencionar ou responder o bot, a mensagem e algumas mensagens recentes do canal (nome exibido e texto) são enviadas à <strong>OpenAI</strong>, provedora do modelo, apenas para gerar a resposta.</p>
          </section>

          <section>
            <h2>4. Com quem compartilhamos</h2>
            <ul>
              <li><strong>Equipe do servidor:</strong> vê os dados do próprio servidor (por exemplo, logs, XP, moedas e ocorrências de erro daquele servidor), nunca os de outros servidores.</li>
              <li><strong>Equipe técnica da BraFurries:</strong> acessa o necessário para operar o Coddy e corrigir falhas. Alertas de erro, com nome e ID de quem foi afetado, são enviados à equipe por um canal privado no Telegram.</li>
              <li><strong>Provedores:</strong> Discord (onde o bot funciona), OpenAI (somente quando a IA é usada) e os serviços de hospedagem do site e do bot.</li>
            </ul>
            <p class="mt-3">Não vendemos nem alugamos dados pessoais.</p>
          </section>

          <section>
            <h2>5. Por quanto tempo guardamos</h2>
            <p>Ocorrências de falhas: até 90 dias. Os demais dados ficam guardados enquanto o recurso correspondente estiver em uso no servidor. Remover o Coddy de um servidor não apaga os dados automaticamente; para isso, faça um pedido pelo contato abaixo.</p>
          </section>

          <section>
            <h2>6. Seus direitos</h2>
            <p>Você pode pedir confirmação e acesso aos seus dados, correção, exclusão e informações sobre o compartilhamento, escrevendo para <a href="mailto:privacidade@brafurries.com.br">privacidade&#64;brafurries.com.br</a>. Para confirmarmos que a conta é sua, podemos pedir que você envie uma mensagem pelo próprio Discord. A equipe do servidor também pode apagar registros do servidor dela.</p>
          </section>

          <section>
            <h2>7. Segurança</h2>
            <p>As conexões usam criptografia, o acesso aos dados é restrito a quem precisa deles para operar o serviço e as permissões no site seguem as permissões que você tem no Discord.</p>
          </section>

          <section>
            <h2>8. Idade mínima</h2>
            <p>O Coddy segue a idade mínima exigida pelo Discord no seu país. Cada servidor pode exigir idade maior.</p>
          </section>

          <section>
            <h2>9. Mudanças</h2>
            <p>Se esta política mudar, atualizamos a data no topo desta página. Mudanças relevantes também são avisadas no site.</p>
          </section>
        } @else {
          <section>
            <p>Estes termos valem para o uso do bot Coddy e do site <strong>coddy.brafurries.com.br</strong>, oferecidos pela <strong>BraFurries</strong>. Ao adicionar o Coddy a um servidor ou usá-lo, você concorda com eles e com a <a routerLink="/privacidade">Política de Privacidade</a>.</p>
          </section>

          <section>
            <h2>1. O serviço</h2>
            <p>O Coddy oferece recursos de moderação, portaria, logs, engajamento (XP, moedas, loja, sorteios), automações e IA para servidores do Discord, configuráveis pelo site. Os recursos podem mudar, ser adicionados ou removidos com o tempo.</p>
          </section>

          <section>
            <h2>2. Idade e regras do Discord</h2>
            <p>Para usar o Coddy você precisa ter a idade mínima exigida pelo Discord no seu país e seguir os <a href="https://discord.com/terms" target="_blank" rel="noopener noreferrer">Termos de Serviço</a> e as <a href="https://discord.com/guidelines" target="_blank" rel="noopener noreferrer">Diretrizes da Comunidade</a> do Discord.</p>
          </section>

          <section>
            <h2>3. Responsabilidades da equipe do servidor</h2>
            <p>Quem adiciona e configura o Coddy é responsável por como ele é usado no servidor: as permissões que concede, os recursos que ativa, as regras que aplica aos membros e o aviso aos membros sobre recursos que registram atividade (como logs e recordes de jogo).</p>
          </section>

          <section>
            <h2>4. O que não é permitido</h2>
            <ul>
              <li>Usar o Coddy para assédio, spam, golpes ou qualquer atividade ilegal ou contrária às regras do Discord.</li>
              <li>Tentar burlar limites, explorar falhas ou sobrecarregar o bot ou o site de propósito.</li>
              <li>Tentar acessar dados de servidores ou pessoas sem autorização.</li>
            </ul>
            <p class="mt-3">Se encontrar uma falha, avise a equipe pelo contato abaixo em vez de explorá-la.</p>
          </section>

          <section>
            <h2>5. Moedas e itens virtuais</h2>
            <p>Moedas, itens e prêmios do Coddy são virtuais e existem só dentro de cada servidor. Não têm valor em dinheiro, não podem ser trocados por dinheiro e podem ser ajustados pela equipe do servidor.</p>
          </section>

          <section>
            <h2>6. Disponibilidade</h2>
            <p>Fazemos o possível para manter o Coddy funcionando, mas o serviço é oferecido como está, sem garantia de funcionamento contínuo ou livre de erros, e pode ficar indisponível para manutenção ou por falhas do Discord e de outros provedores.</p>
          </section>

          <section>
            <h2>7. Suspensão</h2>
            <p>A BraFurries pode limitar o uso ou retirar o Coddy de servidores que violem estes termos ou as regras do Discord.</p>
          </section>

          <section>
            <h2>8. Responsabilidade</h2>
            <p>Na medida permitida pela lei, a BraFurries não se responsabiliza por decisões tomadas pelas equipes dos servidores com o uso do Coddy, nem por perdas de moedas, itens ou configurações causadas por falhas, ajustes da equipe ou indisponibilidade.</p>
          </section>

          <section>
            <h2>9. Mudanças e lei aplicável</h2>
            <p>Podemos atualizar estes termos; a data no topo indica a versão em vigor. Estes termos seguem as leis do Brasil.</p>
          </section>
        }

        <section class="rounded-2xl bg-gray-50 p-5">
          <h2 class="!mt-0">Contato</h2>
          <p>Dúvidas, pedidos sobre seus dados ou denúncias: <a href="mailto:privacidade@brafurries.com.br">privacidade&#64;brafurries.com.br</a>.</p>
        </section>
      </div>
    </article>
  `,
  styles: [`
    .legal h2 { font-family: Amaranth, sans-serif; font-size: 1.35rem; font-weight: 700; color: #1f1d2b; margin-bottom: .5rem; }
    .legal ul { list-style: disc; padding-left: 1.25rem; display: grid; gap: .5rem; }
    .legal a { color: #7c3aed; font-weight: 600; }
  `]
})
export class CoddyLegalComponent {
  readonly doc: 'privacy' | 'terms' = inject(ActivatedRoute).snapshot.data['doc'] === 'terms' ? 'terms' : 'privacy';
  readonly updated = this.doc === 'privacy' ? '30 de dezembro de 2026' : '22 de dezembro de 2026';
}
