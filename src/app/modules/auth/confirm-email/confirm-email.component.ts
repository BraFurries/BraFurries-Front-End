import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UserService } from '../../../core/services/user.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorResponse } from '../../../shared/models/api/errors/error';

@Component({
  selector: 'app-confirm-email',
  templateUrl: './confirm-email.component.html',
  standalone: true,
  imports: [CommonModule, RouterModule]
})
export class ConfirmEmailComponent implements OnInit {
  isLoading = true;
  isSuccess = false;
  errorMessage = '';
  isEmailChange = false;
  awaitingChangeConfirmation = false;
  private changeToken = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService
  ) {}

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');

    if (!token) {
      this.isLoading = false;
      this.errorMessage = 'Token de confirmação não fornecido na URL.';
      return;
    }

    this.isEmailChange = this.route.snapshot.queryParamMap.get('change') === '1';
    if (this.isEmailChange) {
      // A GET/link preview never changes a credential. Require an explicit click.
      this.changeToken = token;
      this.awaitingChangeConfirmation = true;
      this.isLoading = false;
      return;
    }
    this.userService.confirmEmail(token).subscribe({
      next: () => {
        this.isLoading = false;
        this.isSuccess = true;
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 5000);
      },
      error: (err: HttpErrorResponse) => {
        this.isLoading = false;
        const apiError = err.error as ApiErrorResponse;
        if (apiError?.message) {
          this.errorMessage = apiError.message;
        } else {
          this.errorMessage = 'Ocorreu um erro ao confirmar o e-mail.';
        }
      }
    });
  }
  confirmChange(): void {
    if (this.isLoading || !this.awaitingChangeConfirmation || !this.changeToken) return;
    this.isLoading = true;
    this.awaitingChangeConfirmation = false;
    this.userService.confirmAccountEmailChange(this.changeToken).subscribe({
      next: result => {
        this.changeToken = '';
        if (this.userService.getUser()?.id === result.userId) this.userService.finishSocialLoginSecurityChange();
        this.isLoading = false;
        this.isSuccess = true;
      },
      error: (err: HttpErrorResponse) => {
        this.changeToken = '';
        this.isLoading = false;
        this.errorMessage = (err.error as ApiErrorResponse)?.message || 'Não foi possível confirmar o novo e-mail. Solicite outro link no perfil.';
      }
    });
  }
}
