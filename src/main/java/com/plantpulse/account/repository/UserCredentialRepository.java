package com.plantpulse.account.repository;

import com.plantpulse.account.model.UserCredential;
import com.plantpulse.account.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserCredentialRepository extends JpaRepository<UserCredential, Long> {
    Optional<UserCredential> findByUser(User user);
}
